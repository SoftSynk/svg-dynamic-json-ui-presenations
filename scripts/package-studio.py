"""Package a built Studio as a deterministic, installation-free offline ZIP."""

import argparse
import hashlib
import json
from pathlib import Path
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


PROJECT = Path(__file__).resolve().parents[1]
PREFIX = 'visual-studio-offline/'
MANIFEST = 'manifest-sha256.json'
LAUNCHER = 'testing/serve-production.mjs'
README = """# Visual Studio offline

1. Extract this archive and open a terminal in the `visual-studio-offline` folder.
2. With Node.js 22.12 or later, run `node testing/serve-production.mjs`.
   All assets are included. No package installation or internet connection is needed.
3. Open [Visual Studio](http://127.0.0.1:4178/studio/) in your browser.
   The launcher listens only on IPv4 loopback. If port 4178 is in use, set
   `STUDIO_TEST_PORT` to another local port and use the URL printed at startup.
4. Press Ctrl+C in the terminal to shut down the launcher.

Exported interactive players open directly from disk. The Studio itself uses the local
launcher to load its assets. The SHA-256 manifest covers the launcher and all assets.
"""


def files_from_build(project):
    dist = project / 'frontend/dist'
    launcher = project / LAUNCHER
    if not (dist / 'index.html').is_file():
        raise ValueError('Build frontend/dist before packaging Studio.')
    if launcher.is_symlink() or not launcher.is_file():
        raise ValueError(f'Expected a regular launcher at {LAUNCHER}.')
    files = {LAUNCHER: launcher}
    for file in dist.rglob('*'):
        if file.is_symlink():
            raise ValueError(f'Unexpected symbolic link in build: {file.relative_to(project)}')
        if file.is_file():
            files[file.relative_to(project).as_posix()] = file
    return files


def add_file(archive, name, content):
    entry = ZipInfo(PREFIX + name)
    entry.create_system = 3
    entry.external_attr = 0o100644 << 16
    archive.writestr(entry, content, compress_type=ZIP_DEFLATED, compresslevel=9)


def package(output, project=PROJECT):
    if output.is_relative_to(project / 'frontend/dist'):
        raise ValueError('Choose an archive path outside the built assets.')
    files = files_from_build(project)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        staged = Path(temp) / output.name
        digests = {}
        with ZipFile(staged, 'w') as archive:
            for name in sorted([*files, 'README.md']):
                content = README.encode('utf-8') if name == 'README.md' else files[name].read_bytes()
                digests[name] = hashlib.sha256(content).hexdigest()
                add_file(archive, name, content)
            contents = json.dumps(digests, indent=2, sort_keys=True) + '\n'
            add_file(archive, MANIFEST, contents.encode('utf-8'))

        with ZipFile(staged) as archive:
            for name, digest in digests.items():
                if hashlib.sha256(archive.read(PREFIX + name)).hexdigest() != digest:
                    raise ValueError(f'Archive checksum mismatch: {name}')
        staged.replace(output)
    return len(digests)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path, metavar='PATH.ZIP')
    args = parser.parse_args()
    try:
        output = args.output.resolve()
        count = package(output)
    except (OSError, ValueError) as error:
        parser.exit(1, f'{error}\n')
    print(f'Packaged {count} files in {output}')
