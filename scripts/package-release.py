"""Package the built studio and its source as a reproducible release archive."""

import argparse
from base64 import b64encode
import hashlib
from http.client import HTTPConnection
import json
import os
from pathlib import Path
from queue import Empty, Queue
import re
import shutil
import subprocess
import sys
import tempfile
from threading import Thread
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


def interactive_inventory(project):
    """Verify all editable and compiled source profiles using the staged code and built runners."""
    script = """
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { htmlEntries } from './frontend/interactive/catalog.mjs';
import { componentList, componentDocument } from './frontend/interactive/components.mjs';
import { example, parseHtml, sourceFor } from './frontend/interactive/profiles.mjs';
import { editableSource, fragment } from './frontend/interactive/authoring.mjs';
import { groups } from './frontend/interactive/build.mjs';
import { createCatalog } from './studio/catalog.mjs';
import { createApi } from './agent/server.mjs';
import templates from './templates/registry.json' with { type: 'json' };

// Load the staged API and its dependencies without opening a listening socket.
assert.equal(typeof createApi, 'function');
const runners = new Map();
for (const group of groups) {
    runners.set(group, await readFile('frontend/dist/interactive-' + group + '.html', 'utf8'));
}
for (const { id, group } of htmlEntries) {
    const model = example(id);
    const source = sourceFor(model);
    assert.deepEqual(parseHtml(source), model, id);
    const runner = runners.get(group);
    const restored = await editableSource(fragment(model, runner), () => runner);
    assert.deepEqual(parseHtml(restored), model, id);
    if (id !== 'request-volume') assert.equal(restored, source, id);
}
const json = createCatalog(templates).entries.map(({ id }) => id);
const types = new Set(componentList.map(({ type }) => type));
assert.equal(types.size, componentList.length, 'Duplicate HTML component type');
for (const { id, group } of htmlEntries) {
    if (group !== 'composition') assert(types.has(id), 'Missing reusable component for ' + id);
}
for (const { type, title } of componentList) {
    const { doc: model } = componentDocument(type);
    assert.equal(model.title, title);
    assert.equal(model.data.blocks[0].type, type);
    assert.deepEqual(parseHtml(sourceFor(model)), model, type);
}
console.log(JSON.stringify({ html: htmlEntries, json, groups, components: componentList }));
"""
    output = subprocess.check_output(['node', '--input-type=module', '--eval', script], cwd=project)
    return json.loads(output)


def verify_runner(path):
    html = path.read_bytes()
    policy = re.search(rb'<meta http-equiv="Content-Security-Policy" content="([^"]+)">', html)
    if policy is None or b"default-src 'none'" not in policy[1] or b'<!--SNAPSHOT-->' not in html:
        raise ValueError(f'Missing playback policy or snapshot placeholder: {path.name}.')
    for element, directive in [(b'script', b'script-src'), (b'style', b'style-src')]:
        matches = re.findall(b'<' + element + b'>(.*?)</' + element + b'>', html, re.DOTALL)
        if len(matches) != 1:
            raise ValueError(f'Expected one inline {element.decode()} block: {path.name}.')
        digest = b64encode(hashlib.sha256(matches[0]).digest())
        expected = directive + b" 'sha256-" + digest + b"'"
        if expected not in policy[1].split(b'; '):
            raise ValueError(f'Content Security Policy hash mismatch: {path.name} {element.decode()}.')


def jpeg_dimensions(data):
    """Read dimensions from the JPEG Start of Frame segment."""
    if not data.startswith(b'\xff\xd8') or not data.endswith(b'\xff\xd9'):
        return None
    frames = {0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf}
    offset = 2
    while offset + 4 <= len(data) and data[offset] == 0xff:
        # JPEG permits extra 0xff fill bytes before a marker.
        while offset < len(data) and data[offset] == 0xff:
            offset += 1
        if offset + 3 > len(data) or data[offset] in {0xda, 0xd9}:
            break
        marker = data[offset]
        size = int.from_bytes(data[offset + 1:offset + 3], 'big')
        if size < 2 or offset + 1 + size > len(data):
            break
        if marker in frames and size >= 8:
            height = int.from_bytes(data[offset + 4:offset + 6], 'big')
            width = int.from_bytes(data[offset + 6:offset + 8], 'big')
            return width, height
        offset += 1 + size
    return None


def verify_catalog_thumbnails(directory, inventory):
    html_entries = inventory['html']
    standalone = {entry['id'] for entry in html_entries if entry['group'] != 'composition'}
    block_types = [component['type'] for component in inventory['components']
                   if component['type'] not in standalone]
    block_names = [f'block-{name}.jpg' for name in block_types]
    names = ([f"{entry['id']}.jpg" for entry in html_entries]
             + [f'json-{name}.jpg' for name in inventory['json']]
             + block_names)
    expected = set(names)
    if len(block_types) != 41 or len(expected) != len(names):
        raise ValueError('The release inventory must have 41 block previews and unique thumbnail filenames.')
    thumbs = build_files(directory)
    if expected != set(thumbs):
        missing = ', '.join(sorted(expected.difference(thumbs)))
        extra = ', '.join(sorted(set(thumbs).difference(expected)))
        raise ValueError(f'Expected {len(expected)} catalog thumbnails. Missing {missing or "none"}; extra {extra or "none"}.')
    seen = {}
    for name, path in sorted(thumbs.items()):
        data = path.read_bytes()
        if jpeg_dimensions(data) != (360, 240):
            raise ValueError(f'Expected a 360 × 240 JPEG thumbnail: {name}.')
        digest = hashlib.sha256(data).digest()
        if digest in seen:
            raise ValueError(f'Duplicate catalog thumbnails: {seen[digest]} and {name}.')
        seen[digest] = name


def verify_interactive_assets(project):
    inventory = interactive_inventory(project)
    html_entries, json_ids, groups = inventory['html'], inventory['json'], inventory['groups']
    html_ids = {entry['id'] for entry in html_entries}
    if len(html_entries) != 69 or len(html_ids) != len(html_entries) or len(json_ids) != 46 or len(set(json_ids)) != len(json_ids):
        raise ValueError('The release inventory must contain 69 unique HTML and 46 unique JSON entries.')
    if {entry['id'] for entry in html_entries if entry['group'] == 'composition'} != {
        'composition', 'product-review', 'learning-guide'
    }:
        raise ValueError('The release inventory is missing a composition example.')
    dist = project / 'frontend/dist'
    expected_runners = {f'interactive-{group}.html' for group in groups}
    if expected_runners != {path.name for path in dist.glob('interactive-*.html')}:
        raise ValueError('The built interactive runner files do not match all profile groups.')
    for name in sorted(expected_runners):
        verify_runner(dist / name)
    verify_catalog_thumbnails(dist / 'thumbnails', inventory)
    for name, text in [('third-party-licenses.txt', b'react -'), ('inter-OFL.txt', b'SIL OPEN FONT LICENSE'),
                       ('tailwind-LICENSE.txt', b'MIT License')]:
        if text not in (dist / name).read_bytes():
            raise ValueError(f'Missing expected distribution license in {name}.')
    analytics = (dist / 'interactive-analytics.html').read_bytes()
    for library in [b'@observablehq/plot ', b'd3-array ', b'd3-sankey ']:
        if library not in analytics:
            raise ValueError(f'Missing embedded notice for {library.decode().strip()}.')
    return inventory


def verify_agent_cli(project):
    """Exercise both agent renderers with the examples shipped in the skill."""
    for sample, mode in [('dashboard', 'html'), ('deck', 'json')]:
        path = f'skills/visual-studio/examples/{sample}.json'
        receipt = json.loads(subprocess.check_output(['node', 'scripts/visual.mjs', 'check', path], cwd=project))
        if receipt.get('ok') is not True or receipt.get('mode') != mode or receipt.get('warnings'):
            raise ValueError(f'Expected a valid {mode} example without warnings: {path}')


def verify_html_cli(project, workspace, inventory):
    def cli(*args):
        return subprocess.check_output(['node', 'frontend/scripts/interactive.mjs', *args], cwd=project)

    if json.loads(cli('list')) != inventory['html']:
        raise ValueError('The HTML CLI catalog differs from the built Studio catalog.')
    if json.loads(cli('components')) != inventory['components']:
        raise ValueError('The HTML CLI component catalog differs from the built Studio catalog.')
    compose_path = workspace / 'custom-composition.json'
    source_path = workspace / 'custom-composition.html'
    compose_path.write_text(json.dumps({
        'title': 'Release composition',
        'blocks': [json.loads(cli('component', 'metric')), json.loads(cli('component', 'request-volume'))],
    }), encoding='utf-8')
    cli('compose', compose_path, source_path)
    if cli('check', source_path).decode().strip() != 'Valid · composition · v1':
        raise ValueError('The public CLI did not produce a valid custom composition.')
    # The source/inline round trip covers every entry in interactive_inventory.
    # Also run the public commands against a representative of every runner.
    entries = {entry['group']: entry['id'] for entry in reversed(inventory['html'])}
    entries['board'] = 'request-volume'
    for entry_id in entries.values():
        source = workspace / f'{entry_id}.source.html'
        inline = workspace / f'{entry_id}.inline.html'
        player = workspace / f'{entry_id}.player.html'
        source.write_bytes(cli('template', entry_id))
        cli('inline', source, inline)
        expected = f'Valid · {entry_id} · v1'
        for path in (source, inline):
            if cli('check', path).decode().strip() != expected:
                raise ValueError(f'HTML CLI round trip did not validate {path.name}.')
        cli('export', inline, player)
        if b'<iframe ' not in player.read_bytes() or b'sandbox="allow-scripts"' not in player.read_bytes():
            raise ValueError(f'HTML CLI failed to create a standalone player for {entry_id}.')
    source = workspace / 'request-volume.source.html'
    full = workspace / 'request-volume.full.html'
    cli('export', source, full, '--all', '--days=30')
    if b'12,240 requests' not in (workspace / 'request-volume.player.html').read_bytes():
        raise ValueError('The selected player does not report the 7-day request total.')
    if b'43,140 requests' not in full.read_bytes():
        raise ValueError('The full player does not report the 30-day request total.')


def verify_offline_launcher(directory):
    output = Queue()
    command = ['node', 'testing/serve-production.mjs']
    with subprocess.Popen(command, cwd=directory, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          env={**os.environ, 'STUDIO_TEST_PORT': '0'}, text=True) as server:
        Thread(target=lambda: output.put(server.stdout.readline()), daemon=True).start()
        try:
            try:
                line = output.get(timeout=12)
            except Empty as error:
                raise ValueError('The unpacked Studio launcher did not start.') from error
            match = re.fullmatch(r'Visual Studio is running at http://127\.0\.0\.1:(\d+)/studio/\s*', line)
            if not match:
                raise ValueError(f'The unpacked Studio did not announce a loopback address: {line.strip()}')
            connection = HTTPConnection('127.0.0.1', int(match[1]), timeout=5)
            try:
                dist = directory / 'frontend/dist'
                files = {'': dist / 'index.html', **build_files(dist)}
                for name, path in files.items():
                    connection.request('GET', '/studio/' + name)
                    response = connection.getresponse()
                    if response.status != 200 or response.read() != path.read_bytes():
                        raise ValueError(f'The unpacked Studio could not serve {name or "its entry page"}.')
                    expected = "frame-ancestors 'self'" if re.fullmatch(r'interactive-[a-z]+\.html', name) else "frame-ancestors 'none'"
                    if expected not in response.getheader('Content-Security-Policy', ''):
                        raise ValueError(f'Unexpected framing policy for {name or "the entry page"}.')
            finally:
                connection.close()
        finally:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait()


def verify_offline_package(project, workspace):
    archive_path = workspace / 'studio-offline.zip'
    subprocess.run([sys.executable, 'scripts/package-studio.py', '--output', str(archive_path)],
                   cwd=project, check=True, stdout=subprocess.DEVNULL)
    prefix = 'visual-studio-offline/'
    with ZipFile(archive_path) as archive:
        manifest = json.loads(archive.read(prefix + 'manifest-sha256.json'))
        expected = {'README.md', 'testing/serve-production.mjs'}
        expected.update(f'frontend/dist/{name}' for name in build_files(project / 'frontend/dist'))
        if set(manifest) != expected or sorted(archive.namelist()) != sorted(
                [prefix + name for name in expected] + [prefix + 'manifest-sha256.json']):
            raise ValueError('The offline archive does not contain the exact launcher and tested assets.')
        for name, value in manifest.items():
            if hashlib.sha256(archive.read(prefix + name)).hexdigest() != value:
                raise ValueError(f'Offline archive checksum mismatch: {name}.')
            if name != 'README.md' and value != checksum(project / name):
                raise ValueError(f'Offline archive differs from the staged release: {name}.')
        archive.extractall(workspace)
    verify_offline_launcher(workspace / prefix)


def verify_interactive_release(project, workspace):
    dist = project / 'frontend/dist'
    # The synthetic JSON-only fixtures still exercise the original release path.
    if not (project / 'frontend/interactive/registry.json').exists() and not list(dist.glob('interactive-*.html')):
        return
    workspace.mkdir(parents=True, exist_ok=True)
    inventory = verify_interactive_assets(project)
    verify_agent_cli(project)
    verify_html_cli(project, workspace, inventory)
    verify_offline_package(project, workspace)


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
        verify_interactive_release(staging, Path(directory) / 'interactive-verification')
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
