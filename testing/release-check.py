"""Regressions for the distribution boundary and reproducibility of tested assets."""
import importlib.util
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/package-release.py'
spec = importlib.util.spec_from_file_location('studio_release', SCRIPT)
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve() / 'project'
        self.root.mkdir()

    def write(self, name, content):
        file = self.root / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(content, encoding='utf-8')

    def test_checkout_only_selects_tracked_distribution_sources(self):
        self.write('README.md', 'intended for distribution')
        self.write('local-notes.txt', 'working notes')
        subprocess.run(['git', 'init', '-q'], cwd=self.root, check=True)
        subprocess.run(['git', 'add', 'README.md'], cwd=self.root, check=True)
        self.assertEqual(set(release.source_files(self.root)), {'README.md'})

    def test_exported_tree_rejects_a_linked_source_directory(self):
        outside = self.root.parent / 'outside'
        outside.mkdir()
        (outside / 'notes.txt').write_text('external', encoding='utf-8')
        (self.root / 'assets').symlink_to(outside, target_is_directory=True)
        self.write(release.MANIFEST, json.dumps({'assets/notes.txt': 'unused'}))
        with self.assertRaisesRegex(ValueError, 'Expected regular release source'):
            release.source_files(self.root)

    def test_package_keeps_plugin_and_excludes_local_session_artifacts(self):
        names = ['.claude/settings.local.json', '.claude/presentations/demo/preview.html',
                 'claude-code/plugin/.claude-plugin/plugin.json', '.claude/skills/demo/SKILL.md']
        for name in names:
            self.write(name, '{}')
        self.write(release.MANIFEST, json.dumps(dict.fromkeys(names, 'unused')))
        self.assertEqual(set(release.source_files(self.root)), set(names[-2:]))

    def test_interactive_release_profiles_and_offline_archive(self):
        project = SCRIPT.parents[1]
        if not (project / 'frontend/dist/index.html').is_file():
            self.skipTest('Build the frontend to exercise the real interactive release assets.')
        release.verify_interactive_release(project, self.root / 'interactive')

    def test_release_rebuild_detects_stale_or_unrelated_assets(self):
        # Use a real, dependency-free npm build to exercise the same packaging entry point.
        self.write('frontend/package.json', json.dumps({'scripts': {'build': 'node build.mjs'}}))
        self.write('frontend/build.mjs', """
import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('dist', {recursive: true});
copyFileSync('index.html', 'dist/index.html');
""")
        self.write('frontend/index.html', 'current studio')
        names = ['frontend/' + name for name in ['package.json', 'build.mjs', 'index.html']]
        self.write(release.MANIFEST, json.dumps(dict.fromkeys(names, 'unused')))
        self.write('frontend/dist/index.html', 'current studio')
        (self.root / 'frontend/node_modules').mkdir()
        sources = release.source_files(self.root)
        def build(staging):
            return release.verify_build(self.root, sources, self.root.parent / staging)
        self.assertEqual(set(build('good')), {'frontend/dist/index.html'})
        self.write('frontend/dist/index.html', 'old studio')
        with self.assertRaisesRegex(ValueError, 'Tested asset differs'):
            build('stale')
        self.write('frontend/dist/unrelated.js', 'extra')
        with self.assertRaisesRegex(ValueError, 'Built file list differs'):
            build('extra')

    def make_candidate(self, name, note='same input', omit=None):
        """Small, real Git inventory with executable frontend, adapter and exporter entry points."""
        root = self.root.parent / name
        source = '{"version":"1.0","title":"Example"}'
        files = {
            'package.json': '{"name":"demo-studio","version":"1.0.0"}',
            'README.md': note,
            'quality-assurance/README.md': 'Release records',
            release.MANIFEST: '{}',
            'examples/json/deck.json': source,
            'frontend/package.json': '{"scripts":{"build":"node build.mjs"}}',
            'frontend/build.mjs': "import fs from 'node:fs'; fs.mkdirSync('dist'); fs.copyFileSync('index.html','dist/index.html');",
            'frontend/index.html': '<title>Studio</title>',
            'scripts/build-offline.py': 'import sys; assert sys.argv[1:] == ["--check"]',
            'claude-code/prepare-plugin.mjs': '',
            'claude-code/.claude-plugin/marketplace.json': json.dumps({
                'name': 'visual-presentation-local',
                'plugins': [{'name': 'session-visuals', 'source': './plugin'}],
            }),
            'claude-code/plugin/.claude-plugin/plugin.json': '{"name":"session-visuals"}',
            'claude-code/plugin/hooks/hooks.json': '{"modules":["./activate.mjs"]}',
            'claude-code/plugin/hooks/activate.mjs': "import './helper.mjs'; export function register() {}",
            'claude-code/plugin/hooks/register.mjs': 'export function register() {}',
            'claude-code/plugin/hooks/helper.mjs': '',
            'claude-code/plugin/runtime/cli.mjs': """
import fs from 'node:fs';
import path from 'node:path';
import './helper.mjs';
const sourcePath = path.join(process.argv[3], 'card.json');
const previewPath = path.join(process.argv[3], 'card.html');
const source = fs.readFileSync('examples/json/deck.json');
fs.writeFileSync(sourcePath, source);
fs.writeFileSync(previewPath, 'data:application/json;base64,' + source.toString('base64'));
console.log(JSON.stringify({ok:true, sourcePath, previewPath}));
""",
            'claude-code/plugin/runtime/helper.mjs': '',
            'scripts/present.mjs': """
import fs from 'node:fs';
import './helper.mjs';
fs.writeFileSync(process.argv[3], 'data:application/json;base64,' + fs.readFileSync(process.argv[2]).toString('base64'));
""",
            'scripts/helper.mjs': '',
        }
        for skill in ('present', 'progress', 'question'):
            files[f'claude-code/plugin/skills/{skill}/SKILL.md'] = f'---\nname: {skill}\n---\nExample skill.'
        for relative, content in files.items():
            target = root / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content, encoding='utf-8')
        shutil.copy2(SCRIPT, root / 'scripts/package-release.py')
        subprocess.run(['git', 'init', '-q'], cwd=root, check=True)
        subprocess.run(['git', 'add', '.'], cwd=root, check=True)
        if omit:
            subprocess.run(['git', 'rm', '-q', '--cached', '--', omit], cwd=root, check=True)
        (root / 'frontend/node_modules').mkdir()
        (root / 'frontend/dist').mkdir()
        shutil.copy2(root / 'frontend/index.html', root / 'frontend/dist/index.html')
        return root

    def package(self, candidate):
        return subprocess.run([sys.executable, 'scripts/package-release.py', '--output-dir',
                               str(self.root / 'release')], cwd=candidate, capture_output=True, text=True)

    def test_selected_sources_must_load_the_hook_adapter_and_exporter(self):
        for group, omitted in [('hooks', 'claude-code/plugin/hooks/helper.mjs'),
                               ('adapter', 'claude-code/plugin/runtime/helper.mjs'),
                               ('exporter', 'scripts/helper.mjs')]:
            with self.subTest(group=group):
                candidate = self.make_candidate(group, omit=omitted)
                self.assertTrue((candidate / omitted).is_file())
                result = self.package(candidate)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('ERR_MODULE_NOT_FOUND', result.stderr)
                self.assertEqual((candidate / release.MANIFEST).read_text(), '{}')
                self.assertEqual(list((self.root / 'release').iterdir()), [])

    def test_selected_sources_must_include_plugin_discovery_files(self):
        omitted_paths = [
            'claude-code/.claude-plugin/marketplace.json',
            'claude-code/plugin/.claude-plugin/plugin.json',
            'claude-code/plugin/hooks/hooks.json',
            'claude-code/plugin/hooks/activate.mjs',
            *(f'claude-code/plugin/skills/{skill}/SKILL.md' for skill in ('present', 'progress', 'question')),
        ]
        for index, omitted in enumerate(omitted_paths):
            with self.subTest(omitted=omitted):
                candidate = self.make_candidate(f'omission-{index}', omit=omitted)
                self.assertTrue((candidate / omitted).is_file())
                result = self.package(candidate)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(omitted, result.stderr)
                self.assertEqual((candidate / release.MANIFEST).read_text(), '{}')
                self.assertEqual(list((self.root / 'release').iterdir()), [])

    def test_hook_descriptor_must_point_to_a_registration_function(self):
        candidate = self.make_candidate('missing-register')
        descriptor = candidate / 'claude-code/plugin/hooks/hooks.json'
        descriptor.write_text('{"modules":["./helper.mjs"]}')
        result = self.package(candidate)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('register', result.stderr)
        self.assertEqual((candidate / release.MANIFEST).read_text(), '{}')
        self.assertEqual(list((self.root / 'release').iterdir()), [])

    def test_marketplace_selects_the_plugin_at_its_declared_source(self):
        candidate = self.make_candidate('local-marketplace')
        marketplace = candidate / 'claude-code/.claude-plugin/marketplace.json'
        catalog = json.loads(marketplace.read_text())
        catalog['plugins'][0]['source'] = './local-plugin'
        marketplace.write_text(json.dumps(catalog))
        (candidate / 'claude-code/plugin').rename(candidate / 'claude-code/local-plugin')
        subprocess.run(['git', 'add', '-A', '--', 'claude-code'], cwd=candidate, check=True)
        result = self.package(candidate)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_renamed_checkout_retries_identical_zip_and_recovers_detached_checksum(self):
        first = self.make_candidate('clone-one')
        second = self.make_candidate('clone-two')
        published = self.package(first)
        self.assertEqual(published.returncode, 0, published.stderr)
        archive = self.root / 'release/demo-studio-v1.0.0.zip'
        original = archive.stat()
        digest = archive.with_suffix('.zip.sha256')
        expected_record = f'{release.checksum(archive)}  {archive.name}\n'
        self.assertEqual(digest.read_text(), expected_record)
        with ZipFile(archive) as zipped:
            self.assertTrue(all(path.startswith('demo-studio/') for path in zipped.namelist()))
        digest.unlink()  # A previous publisher stopped after the immutable archive was linked.
        retry = self.package(second)
        self.assertEqual(retry.returncode, 0, retry.stderr)
        self.assertEqual(archive.stat().st_ino, original.st_ino)
        self.assertEqual(digest.read_text(), expected_record)
        self.assertEqual((first / release.MANIFEST).read_bytes(), (second / release.MANIFEST).read_bytes())
        digest.write_text('different detached digest\n')
        conflict = self.package(first)
        self.assertNotEqual(conflict.returncode, 0)
        self.assertEqual(digest.read_text(), 'different detached digest\n')
        self.assertEqual(archive.stat().st_ino, original.st_ino)

    def test_conflicting_orphan_checksum_prevents_publishing_zip(self):
        candidate = self.make_candidate('orphan')
        output = self.root / 'release'
        output.mkdir()
        checksum_file = output / 'demo-studio-v1.0.0.zip.sha256'
        checksum_file.write_text('prior release record\n')
        result = self.package(candidate)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(checksum_file.name, result.stderr)
        self.assertEqual(list(output.iterdir()), [checksum_file])
        self.assertEqual(checksum_file.read_text(), 'prior release record\n')
        self.assertEqual((candidate / release.MANIFEST).read_text(), '{}')

    def test_concurrent_different_candidates_preserve_the_winning_release(self):
        candidates = [self.make_candidate('first', 'first'), self.make_candidate('second', 'second')]
        with ThreadPoolExecutor(max_workers=2) as workers:
            results = list(workers.map(self.package, candidates))
        self.assertCountEqual([0, 1], [result.returncode for result in results])
        winner, loser = sorted(zip(results, candidates), key=lambda pair: pair[0].returncode)
        self.assertIn('Existing release file differs', loser[0].stderr)
        archive = self.root / 'release/demo-studio-v1.0.0.zip'
        with ZipFile(archive) as zipped:
            self.assertEqual(zipped.read('demo-studio/README.md'), (winner[1] / 'README.md').read_bytes())
            self.assertEqual(zipped.read('demo-studio/' + release.MANIFEST), (winner[1] / release.MANIFEST).read_bytes())
        self.assertEqual((loser[1] / release.MANIFEST).read_text(), '{}')
        self.assertEqual(archive.with_suffix('.zip.sha256').read_text(), f'{release.checksum(archive)}  {archive.name}\n')


if __name__ == '__main__':
    unittest.main()
