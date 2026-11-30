"""Regressions for the distribution boundary and reproducibility of tested assets."""
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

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


if __name__ == '__main__':
    unittest.main()
