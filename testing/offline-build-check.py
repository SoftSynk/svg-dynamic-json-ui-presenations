"""Verify named bindings across the portable builder's supported module boundary."""
import importlib.util
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

source = Path(__file__).resolve().parents[1] / 'scripts/build-offline.py'
spec = importlib.util.spec_from_file_location('studio_offline', source)
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


class OfflineModuleTests(unittest.TestCase):
    def test_named_export_alias_round_trip(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            playground = root / 'playground'
            playground.mkdir()
            (playground / 'labels.mjs').write_text("const title = 'Example';\nexport { title as label };\n")
            (playground / 'app.mjs').write_text("import { label as name } from './labels.mjs';\nconsole.log(name);\n")
            with patch.object(builder, 'ROOT', root.resolve()):
                script = builder.bundle_modules()
            result = subprocess.run(['node', '--input-type=commonjs'], input=script,
                                    text=True, capture_output=True, check=True)
            self.assertEqual(result.stdout.strip(), 'Example')

            # A declaration outside the supported subset must not silently import undefined.
            (playground / 'labels.mjs').write_text("export const title = 'Example', label = 'Details';\n")
            with patch.object(builder, 'ROOT', root.resolve()), self.assertRaisesRegex(ValueError, 'Missing named export'):
                builder.bundle_modules()


if __name__ == '__main__':
    unittest.main()
