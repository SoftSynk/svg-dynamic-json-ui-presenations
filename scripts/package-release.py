"""Package the built studio and its source as a reproducible release archive."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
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


def require_build():
    dist = PROJECT / 'frontend/dist'
    expected = [dist / 'index.html']
    assets = dist / 'assets'
    for extension in ('js', 'css'):
        matches = list(assets.glob(f'*.{extension}'))
        if not matches:
            raise ValueError('Build frontend/dist before packaging the release.')
        expected.extend(matches)
    if any(not file.is_file() or file.stat().st_size == 0 for file in expected):
        raise ValueError('Build frontend/dist before packaging the release.')


def project_files():
    files = {}
    for directory, children, entries in os.walk(PROJECT, followlinks=False):
        children[:] = [name for name in children if name not in EXCLUDED_DIRECTORIES]
        parent = Path(directory)
        for name in children:
            path = parent / name
            if path.is_symlink():
                raise ValueError(f'Refusing to package a symbolic link: {path.relative_to(PROJECT)}')
        for name in entries:
            if name in EXCLUDED_FILES or name.startswith('.env.') or name.endswith('.pyc'):
                continue
            file = parent / name
            relative = file.relative_to(PROJECT).as_posix()
            if file.is_symlink():
                raise ValueError(f'Refusing to package a symbolic link: {relative}')
            if not file.is_file():
                raise ValueError(f'Refusing to package a non-regular file: {relative}')
            if relative != MANIFEST:
                files[relative] = file
    return dict(sorted(files.items()))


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
    require_build()
    files = project_files()
    metadata = json.loads((PROJECT / 'package.json').read_text(encoding='utf-8'))
    name = metadata['name']
    version = metadata['version']
    if not re.fullmatch(r'[a-z0-9-]+', name) or not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', version):
        raise ValueError('The package name and release version must be valid filename components.')
    archive = output_dir / f'{name}-v{version}.zip'

    manifest = {relative: checksum(path) for relative, path in files.items()}
    manifest_bytes = (json.dumps(manifest, indent=2, ensure_ascii=False) + '\n').encode('utf-8')
    manifest_path = PROJECT / MANIFEST
    atomic_write(manifest_path, manifest_bytes)
    files[MANIFEST] = manifest_path

    output_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output_dir) as directory:
        staged = Path(directory) / archive.name
        write_archive(staged, files, manifest)
        verify_archive(staged, manifest)
        digest = checksum(staged)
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
    except (OSError, ValueError) as error:
        parser.exit(1, f'{error}\n')
