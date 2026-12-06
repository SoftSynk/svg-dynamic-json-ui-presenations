"""Package the built studio and its source as a reproducible release archive."""

import argparse
from base64 import b64encode
import hashlib
import json
import os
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


def local_plugin_path(base, relative):
    if not isinstance(relative, str) or not relative.startswith('./') or '..' in Path(relative).parts:
        raise ValueError(f'Expected a local relative plugin path, got {relative!r}.')
    return base / relative


def verify_plugin_discovery(marketplace_dir):
    """Follow the advertised local install and the plugin's conventional hook and skill discovery."""
    marketplace = json.loads((marketplace_dir / '.claude-plugin/marketplace.json').read_text(encoding='utf-8'))
    entries = [entry for entry in marketplace.get('plugins', []) if entry.get('name') == 'session-visuals']
    if marketplace.get('name') != 'visual-presentation-local' or len(entries) != 1:
        raise ValueError('Missing advertised install target session-visuals@visual-presentation-local.')
    entry = entries[0]
    plugin = local_plugin_path(marketplace_dir, entry.get('source'))
    manifest = json.loads((plugin / '.claude-plugin/plugin.json').read_text(encoding='utf-8'))
    if manifest.get('name') != entry['name']:
        raise ValueError('Plugin name differs between marketplace and plugin manifests.')
    if any(key in metadata for metadata in (entry, manifest) for key in ('hooks', 'skills')):
        raise ValueError('Release verification expects the default hooks/ and skills/ discovery locations.')
    for skill in ('present', 'progress', 'question'):
        definition = plugin / 'skills' / skill / 'SKILL.md'
        if not definition.read_text(encoding='utf-8').strip():
            raise ValueError(f'Empty plugin skill: {definition}')
    descriptor = plugin / 'hooks/hooks.json'
    modules = json.loads(descriptor.read_text(encoding='utf-8')).get('modules')
    if not isinstance(modules, list) or not modules:
        raise ValueError(f'Expected hook registration modules in {descriptor}.')
    for relative in modules:
        module = local_plugin_path(descriptor.parent, relative)
        subprocess.run(['node', '--input-type=module', '--eval',
                        'const { register } = await import(process.argv[1]); '
                        'if (typeof register !== "function") throw Error("Missing register function: " + process.argv[1]);',
                        module.as_uri()], cwd=plugin, check=True)
    return plugin


def verify_entrypoints(staging, workspace):
    """Run the same local entry points a recipient gets after unpacking the release."""
    subprocess.run(['node', 'claude-code/prepare-plugin.mjs'], cwd=staging, check=True)
    plugin = verify_plugin_discovery(staging / 'claude-code')
    result = subprocess.run(['node', str(plugin / 'runtime/cli.mjs'), 'demo', str(workspace)],
                            cwd=staging, stdout=subprocess.PIPE, text=True)
    if result.returncode:
        raise ValueError(f'The staged adapter demo failed: {result.stdout.strip()}')
    card = json.loads(result.stdout)
    if card.get('ok') is not True:
        raise ValueError('The staged adapter did not produce a presentation.')
    demo_source = Path(card['sourcePath']).read_bytes()
    example = staging / 'examples/json/deck.json'
    standalone = workspace / 'export.html'
    subprocess.run(['node', 'scripts/present.mjs', str(example), str(standalone)], cwd=staging, check=True)
    for html, source in [(Path(card['previewPath']), demo_source), (standalone, example.read_bytes())]:
        if b'data:application/json;base64,' + b64encode(source) not in html.read_bytes():
            raise ValueError(f'Release preview is missing its editable JSON: {html.name}')


def write_archive(archive_path, package_name, files, manifest):
    with ZipFile(archive_path, 'w') as archive:
        for relative, path in sorted(files.items()):
            data = path.read_bytes()
            if relative in manifest and hashlib.sha256(data).hexdigest() != manifest[relative]:
                raise ValueError(f'File changed while packaging: {relative}')
            entry = ZipInfo(f'{package_name}/{relative}')
            entry.create_system = 3
            executable = path.stat().st_mode & 0o111
            entry.external_attr = (0o100644 | executable) << 16
            archive.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)


def verify_archive(archive_path, package_name, manifest):
    prefix = f'{package_name}/'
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


def publish_file(staged, destination):
    # Staging lives on the output filesystem. A hard link claims the final name
    # atomically without replacing another publisher's completed file.
    try:
        os.link(staged, destination)
    except FileExistsError:
        if destination.is_symlink() or not destination.is_file() or checksum(staged) != checksum(destination):
            raise ValueError(f'Existing release file differs: {destination.name}')


def publish_archive(staged, archive):
    digest_file = archive.with_suffix('.zip.sha256')
    record = f'{checksum(staged)}  {archive.name}\n'.encode('ascii')
    if digest_file.is_symlink() or (digest_file.exists() and
                                    (not digest_file.is_file() or digest_file.read_bytes() != record)):
        raise ValueError(f'Existing release file differs: {digest_file.name}')
    staged_digest = staged.with_suffix('.zip.sha256')
    staged_digest.write_bytes(record)
    publish_file(staged, archive)
    publish_file(staged_digest, digest_file)
    if digest_file.read_bytes() != f'{checksum(archive)}  {archive.name}\n'.encode('ascii'):
        raise ValueError('The published archive and detached SHA-256 disagree.')
    return digest_file


def package(output_dir):
    if output_dir.is_relative_to(PROJECT):
        raise ValueError('Choose a release directory outside the project tree.')
    sources = source_files(PROJECT)
    output_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output_dir) as directory:
        staging = Path(directory) / 'source'
        assets = verify_build(PROJECT, sources, staging)
        subprocess.run([sys.executable, 'scripts/build-offline.py', '--check'], cwd=staging, check=True)
        verify_entrypoints(staging, Path(directory))
        metadata = json.loads((staging / 'package.json').read_text(encoding='utf-8'))
        package_name, version = metadata['name'], metadata['version']
        if not re.fullmatch(r'[a-z0-9-]+', package_name) or not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', version):
            raise ValueError('The package name and release version must be valid filename components.')
        archive = output_dir / f'{package_name}-v{version}.zip'
        files = {name: staging / name for name in sources}
        files.update(assets)
        manifest = {name: checksum(path) for name, path in sorted(files.items())}
        manifest_bytes = (json.dumps(manifest, indent=2, ensure_ascii=False) + '\n').encode('utf-8')
        staged_manifest = staging / MANIFEST
        staged_manifest.write_bytes(manifest_bytes)
        files[MANIFEST] = staged_manifest
        staged = Path(directory) / archive.name
        write_archive(staged, package_name, files, manifest)
        verify_archive(staged, package_name, manifest)
        checksum_file = publish_archive(staged, archive)
        atomic_write(PROJECT / MANIFEST, manifest_bytes)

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
