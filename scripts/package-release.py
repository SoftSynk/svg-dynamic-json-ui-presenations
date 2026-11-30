"""Package the built studio and its source as a reproducible release archive."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


PROJECT = Path(__file__).resolve().parents[1]
MANIFEST = 'quality-assurance/manifest-sha256.json'
EXCLUDED_DIRECTORIES = {
    '.agents', '.aws', '.cache', '.codex', '.git', '.hg', '.npm', '.pytest_cache',
    '.svn', '.venv', '.vite', '__MACOSX', '__pycache__', 'node_modules',
    'playwright-report', 'test-results',
}
EXCLUDED_FILES = {'.DS_Store', '.env', '.npmrc'}


def stream_checksum(source):
    digest = hashlib.sha256()
    for data in iter(lambda: source.read(1_048_576), b''):
        digest.update(data)
    return digest.hexdigest()


def checksum(path):
    with path.open('rb') as source:
        return stream_checksum(source)


def source_files(project):
    """Select intentional release sources from a checkout or a distributed archive."""
    if (project / '.git').exists():
        result = subprocess.run(['git', 'ls-files', '-z', '--', '.'], cwd=project,
                                capture_output=True, check=True)
        names = result.stdout.decode('utf-8').rstrip('\0').split('\0')
    else:
        names = json.loads((project / MANIFEST).read_text(encoding='utf-8')).keys()

    files = {}
    for name in names:
        path = Path(name)
        if not name or path.as_posix() != name or path.is_absolute() or '..' in path.parts:
            raise ValueError(f'Invalid release path: {name}')
        if (name in {MANIFEST, '.claude/settings.local.json'}
                or name.startswith(('frontend/dist/', '.claude/presentations/'))
                or EXCLUDED_DIRECTORIES.intersection(path.parts)
                or path.name in EXCLUDED_FILES or path.name.startswith('.env.')
                or path.suffix == '.pyc'):
            continue
        file = project / path
        if not file.is_file() or file.resolve() != file:
            raise ValueError(f'Expected regular release source: {name}')
        files[name] = file
    return files


def build_files(directory):
    files = {}
    for file in directory.rglob('*'):
        if file.is_symlink():
            raise ValueError(f'Unexpected symbolic link in build: {file.name}')
        if file.is_file():
            files[file.relative_to(directory).as_posix()] = file
    return files


def verify_build(project, sources, staging):
    """Rebuild the exact distribution sources and compare to the browser-tested dist."""
    modules = project / 'frontend/node_modules'
    if not modules.is_dir():
        raise ValueError('Install the locked frontend dependencies before packaging.')
    for relative, source in sources.items():
        target = staging / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
    (staging / 'frontend/node_modules').symlink_to(modules, target_is_directory=True)
    subprocess.run(['npm', 'run', 'build'], cwd=staging / 'frontend', check=True,
                   stdout=subprocess.DEVNULL)
    clean = build_files(staging / 'frontend/dist')
    tested = build_files(project / 'frontend/dist')
    if 'index.html' not in clean or clean.keys() != tested.keys():
        raise ValueError('Built file list differs from a clean build of the release sources. Rebuild and retest.')
    for name, path in clean.items():
        if checksum(path) != checksum(tested[name]):
            raise ValueError(f'Tested asset differs from the release build: {name}. Rebuild and retest.')
    return {f'frontend/dist/{name}': path for name, path in clean.items()}


def atomic_write(path, content):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temporary:
        staged = Path(temporary.name)
        try:
            temporary.write(content)
            temporary.close()
            staged.chmod(0o644)
            staged.replace(path)
        finally:
            staged.unlink(missing_ok=True)


def write_archive(archive_path, files, manifest):
    with ZipFile(archive_path, 'w') as archive:
        for relative, path in sorted(files.items()):
            data = path.read_bytes()
            if relative in manifest and hashlib.sha256(data).hexdigest() != manifest[relative]:
                raise ValueError(f'File changed while packaging: {relative}')
            entry = ZipInfo(f'{PROJECT.name}/{relative}')
            entry.create_system = 3
            executable = path.stat().st_mode & 0o111
            entry.external_attr = (0o100644 | executable) << 16
            archive.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)


def verify_archive(archive_path, manifest):
    prefix = f'{PROJECT.name}/'
    expected = [prefix + path for path in sorted([*manifest, MANIFEST])]
    with ZipFile(archive_path) as archive:
        if archive.namelist() != expected:
            raise ValueError('The archive contents do not match the manifest.')
        if json.loads(archive.read(prefix + MANIFEST)) != manifest:
            raise ValueError('The archived manifest differs from the generated manifest.')
        for relative, digest in manifest.items():
            with archive.open(prefix + relative) as source:
                actual = stream_checksum(source)
            if actual != digest:
                raise ValueError(f'Archive checksum mismatch: {relative}')


def package(output_dir):
    if output_dir.is_relative_to(PROJECT):
        raise ValueError('Choose a release directory outside the project tree.')
    sources = source_files(PROJECT)
    metadata = json.loads((PROJECT / 'package.json').read_text(encoding='utf-8'))
    name = metadata['name']
    version = metadata['version']
    if not re.fullmatch(r'[a-z0-9-]+', name) or not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', version):
        raise ValueError('The package name and release version must be valid filename components.')
    archive = output_dir / f'{name}-v{version}.zip'

    output_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output_dir) as directory:
        staging = Path(directory) / 'source'
        assets = verify_build(PROJECT, sources, staging)
        subprocess.run([sys.executable, 'scripts/build-offline.py', '--check'], cwd=staging, check=True)
        files = {name: staging / name for name in sources}
        files.update(assets)
        manifest = {name: checksum(path) for name, path in sorted(files.items())}
        manifest_bytes = (json.dumps(manifest, indent=2, ensure_ascii=False) + '\n').encode('utf-8')
        staged_manifest = staging / MANIFEST
        staged_manifest.write_bytes(manifest_bytes)
        files[MANIFEST] = staged_manifest
        staged = Path(directory) / archive.name
        write_archive(staged, files, manifest)
        verify_archive(staged, manifest)
        digest = checksum(staged)
        atomic_write(PROJECT / MANIFEST, manifest_bytes)
        staged.replace(archive)
        checksum_file = archive.with_suffix('.zip.sha256')
        atomic_write(checksum_file, f'{digest}  {archive.name}\n'.encode('utf-8'))
        if checksum(archive) != digest:
            raise ValueError('The published archive checksum does not match.')

    print(f'Verified {len(manifest)} files in {archive}')
    print(checksum_file)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path, default=PROJECT.parent / 'release')
    arguments = parser.parse_args()
    try:
        package(arguments.output_dir.resolve())
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f'{error}\n')
