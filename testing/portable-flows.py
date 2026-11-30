"""Regression and release checks for the standalone file-origin playground."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import json
import os
from pathlib import Path
import struct
import subprocess
import unittest
from urllib.error import HTTPError
from urllib.request import urlopen
import xml.etree.ElementTree as ElementTree

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OFFLINE = (ROOT / "playground/offline.html").as_uri()
STORAGE_KEY = "visual-presentation-draft-v1"


class PortableFlows(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH")
        )

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.context = self.browser.new_context(accept_downloads=True, offline=True)
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.page.goto(OFFLINE, wait_until="domcontentloaded")
        self.valid_preview()

    def valid_preview(self):
        expect(self.page.locator("#status")).to_have_attribute("data-state", "valid")

    def test_initial_example_does_not_overwrite_previous_draft(self):
        draft = (ROOT / "examples/json/bindings.json").read_text()
        self.page.locator("#json").fill(draft)
        self.page.wait_for_function(
            "key => localStorage.getItem(key)?.includes('Runtime data binding')", arg=STORAGE_KEY
        )
        for _ in range(2):
            self.page.reload(wait_until="domcontentloaded")
            self.valid_preview()
        self.page.locator("#restore").click()
        expect(self.page.locator("#canvas svg title")).to_have_text("Runtime data binding")
        expect(self.page.locator("#examples")).to_have_value("")
        self.page.locator("#compare").check()
        expect(self.page.locator("#reference")).to_be_hidden()
        self.page.locator("#reset").click()
        expect(self.page.locator("#examples")).not_to_have_value("")
        expect(self.page.locator("#reference")).to_be_visible()
        self.assertIsNone(self.page.evaluate("key => localStorage.getItem(key)", STORAGE_KEY))

    def test_draft_is_saved_when_only_the_preview_override_fails(self):
        self.page.locator("#theme").select_option("dark")
        draft = json.loads((ROOT / "examples/json/bindings.json").read_text())
        draft["tokens"] = {"text": "#202020"}
        self.page.locator("#json").fill(json.dumps(draft))
        expect(self.page.locator("#status")).to_have_attribute("data-state", "invalid")
        self.assertEqual(
            json.loads(self.page.evaluate("key => localStorage.getItem(key)", STORAGE_KEY)),
            draft,
        )
        self.page.reload(wait_until="domcontentloaded")
        self.valid_preview()
        self.page.locator("#restore").click()
        expect(self.page.locator("#canvas svg title")).to_have_text("Runtime data binding")

    def test_immediate_reload_saves_only_a_valid_pending_draft(self):
        draft = (ROOT / "examples/json/bindings.json").read_text()
        for source in (draft, "{"):
            with self.page.expect_navigation(wait_until="domcontentloaded"):
                self.page.evaluate(
                    """source => {
                      const editor = document.querySelector('#json');
                      editor.value = source;
                      editor.dispatchEvent(new InputEvent('input', {bubbles: true}));
                      window.location.reload();
                    }""",
                    source,
                )
            self.valid_preview()
            self.assertEqual(
                self.page.evaluate("key => localStorage.getItem(key)", STORAGE_KEY),
                draft,
            )
        self.page.locator("#restore").click()
        expect(self.page.locator("#canvas svg title")).to_have_text("Runtime data binding")

    def test_mobile_preview_keeps_its_responsive_width_and_catalog(self):
        self.page.set_viewport_size({"width": 390, "height": 844})
        self.page.reload(wait_until="domcontentloaded")
        self.valid_preview()
        expect(self.page.locator("#canvas svg")).to_have_attribute("width", "360")
        expect(self.page.locator("#showPreview")).to_have_attribute("aria-pressed", "true")
        chooser = self.page.get_by_role("combobox", name="Template / component")
        expect(chooser).to_be_visible()
        chooser.select_option("composition")
        expect(self.page.locator("#canvas svg > title")).to_have_text("Settings validation")

    def test_preview_failure_keeps_valid_deck_navigation_available(self):
        chart = json.loads((ROOT / "examples/json/component-chart.json").read_text())
        root = chart["slides"][0]["root"]
        for index in range(6):
            root = {
                "id": f"card-{index}", "type": "card",
                "props": {"title": "Nested"}, "children": [root],
            }
        document = {
            "version": "1.0",
            "title": "Two slides",
            "slides": [
                {"id": "first", "title": "Nested chart", "root": root},
                {
                    "id": "second", "title": "Available slide",
                    "root": {"id": "headline", "type": "text", "props": {"text": "Available"}},
                },
            ],
        }
        self.page.locator("#width").select_option("360")
        editor = self.page.locator("#json")
        editor.fill(json.dumps(document))
        expect(self.page.locator("#status")).to_have_attribute("data-state", "invalid")
        self.assertIsNone(editor.get_attribute("aria-invalid"))
        selector = self.page.locator("#slide")
        expect(selector).to_be_enabled()
        selector.select_option("1")
        self.valid_preview()
        expect(self.page.locator("#canvas svg title")).to_have_text("Available slide")

    def test_obsolete_import_failure_cannot_invalidate_a_newer_edit(self):
        self.page.evaluate(
            """
            () => {
              const deferred = () => new Promise((_, reject) => { window.failImport = reject; });
              File.prototype.text = deferred;
              File.prototype.arrayBuffer = deferred;
            }
            """
        )
        self.page.locator("#import").set_input_files(
            {"name": "slow.json", "mimeType": "application/json", "buffer": b"{}"}
        )
        self.page.wait_for_function("typeof window.failImport === 'function'")
        draft = (ROOT / "examples/json/bindings.json").read_text()
        self.page.locator("#json").fill(draft)
        expect(self.page.locator("#canvas svg title")).to_have_text("Runtime data binding")
        self.page.evaluate("window.failImport(new Error('Obsolete file read'))")
        self.valid_preview()
        expect(self.page.get_by_text("Obsolete file read", exact=True)).to_have_count(0)

    def test_inspector_supports_native_keyboard_selection(self):
        debug = self.page.locator("#debug")
        debug.focus()
        self.page.keyboard.press("Space")
        selector = self.page.get_by_role("combobox", name="Component to inspect")
        expect(selector).to_be_visible()
        selector.focus()
        selector.press("s")
        bounds = json.loads(self.page.locator("#inspection").inner_text())
        self.assertEqual(bounds["id"], selector.input_value())
        self.assertTrue(bounds["localBounds"]["width"] > 0)

    def test_source_actions_preserve_unrelated_number_literals_and_escapes(self):
        source = (ROOT / "examples/json/bindings.json").read_text()
        source = source.replace(
            '"data": {', '"data": {"sentinel":9007199254740993,"escape":"\\u0061",', 1
        )
        editor = self.page.locator("#json")
        editor.fill(source)
        self.page.locator("#format").click()
        self.assertIn("9007199254740993", editor.input_value())
        self.assertIn(r'"\u0061"', editor.input_value())

        self.page.get_by_text("Theme tokens", exact=True).click()
        self.page.get_by_label("text color", exact=True).evaluate(
            """node => {
              node.value = '#202020';
              node.dispatchEvent(new Event('change', {bubbles: true}));
            }"""
        )
        edited = editor.input_value()
        self.assertEqual(json.loads(edited)["tokens"]["text"], "#202020")
        self.assertIn("9007199254740993", edited)
        self.assertIn(r'"\u0061"', edited)

    def test_file_origin_downloads_create_portable_artifacts(self):
        self.page.locator("#compare").check()
        self.page.wait_for_function("document.querySelector('#reference').naturalWidth > 0")
        files = {}
        for kind in ["Svg", "Json", "Png"]:
            with self.page.expect_download() as download:
                self.page.locator(f"#export{kind}").click()
            result = download.value
            self.assertEqual(result.suggested_filename, f"presentation.{kind.lower()}")
            files[kind] = Path(result.path()).read_bytes()

        svg = ElementTree.fromstring(files["Svg"])
        self.assertEqual(svg.tag, "{http://www.w3.org/2000/svg}svg")
        self.assertEqual(json.loads(files["Json"]), json.loads(self.page.locator("#json").input_value()))
        self.assertEqual(files["Png"][:8], b"\x89PNG\r\n\x1a\n")
        width, height = struct.unpack(">II", files["Png"][16:24])
        self.assertEqual((width, height), (int(svg.get("width")) * 2, int(svg.get("height")) * 2))
        self.assertLessEqual(width * height, 16_000_000)

    def test_offline_content_security_policy_blocks_untrusted_inline_script(self):
        self.page.evaluate(
            """
            () => {
              const script = document.createElement('script');
              script.textContent = 'window.untrustedScriptRan = true';
              document.body.append(script);
            }
            """
        )
        self.assertFalse(self.page.evaluate("Boolean(window.untrustedScriptRan)"))

    def test_reference_deck_uses_the_embedded_source_and_exports_its_font(self):
        self.page.locator("#examples").select_option("architecture-patterns-reference")
        editor = self.page.locator("#json")
        authored = (ROOT / "examples/json/architecture-patterns-reference.json").read_text()
        expect(editor).to_have_value(authored)
        expect(self.page.locator("#slide option")).to_have_count(19)
        self.page.locator("#slide").select_option("17")
        svg = self.page.locator("#canvas svg")
        expect(svg).to_have_attribute("viewBox", "0 0 1522 1064")
        self.page.locator("#compare").check()
        expect(self.page.locator("#reference")).to_be_visible()
        with self.page.expect_download() as download:
            self.page.locator("#exportSvg").click()
        exported = Path(download.value.path()).read_text()
        self.assertIn("Final consolidated task", exported)
        self.assertIn("data:font/woff2;base64,", exported)

    @contextmanager
    def loopback_preview(self):
        environment = {**os.environ, "PORT": "0"}
        with subprocess.Popen(
            ["node", str(ROOT / "scripts/serve.mjs")],
            env=environment,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        ) as server, ThreadPoolExecutor(max_workers=1) as output:
            try:
                prefix = "Visual Studio: "
                message = output.submit(server.stdout.readline).result(timeout=5).strip()
                self.assertTrue(message.startswith(prefix), message)
                base_url = message.removeprefix(prefix)
                self.assertTrue(base_url.startswith("http://127.0.0.1:"), base_url)
                yield base_url
            finally:
                server.terminate()
                server.wait(timeout=5)

    def test_local_preview_serves_assets_and_keeps_private_project_files_out(self):
        with self.loopback_preview() as base_url:
            self.check_local_preview(base_url)

    def check_local_preview(self, base_url):
        with urlopen(base_url + "/playground", timeout=3) as redirect:
            self.assertEqual(redirect.geturl(), base_url + "/playground/")
        for path in ("/README.md", "/package.json", "/examples/invalid/unknown-component.json"):
            with self.assertRaises(HTTPError) as response:
                urlopen(base_url + path, timeout=3).close()
            self.assertEqual(response.exception.code, 404, path)
            response.exception.close()

        context = self.browser.new_context(permissions=["clipboard-read", "clipboard-write"])
        self.addCleanup(context.close)
        page = context.new_page()
        page.goto(base_url, wait_until="domcontentloaded")
        expect(page.locator("#status")).to_have_attribute("data-state", "valid")
        page.locator("#copySvg").click()
        expect(page.get_by_text("SVG copied", exact=True)).to_be_visible()
        svg = page.evaluate("navigator.clipboard.readText()")
        self.assertTrue(svg.startswith("<svg "))

    def test_loopback_draft_updates_across_tabs_without_editing_the_other_tab(self):
        context = self.browser.new_context()
        self.addCleanup(context.close)
        with self.loopback_preview() as base_url:
            first = context.new_page()
            second = context.new_page()
            for tab in (first, second):
                tab.goto(base_url, wait_until="domcontentloaded")
                expect(tab.locator("#status")).to_have_attribute("data-state", "valid")
            editor = second.locator("#json")
            restore = second.locator("#restore")
            original_source = editor.input_value()
            expect(restore).to_be_disabled()

            draft = (ROOT / "examples/json/bindings.json").read_text()
            first.locator("#json").fill(draft)
            expect(first.locator("#canvas svg title")).to_have_text("Runtime data binding")
            expect(restore).to_be_enabled()
            expect(editor).to_have_value(original_source)

            restore.click()
            expect(second.locator("#canvas svg title")).to_have_text("Runtime data binding")
            first.locator("#reset").click()
            expect(restore).to_be_disabled()
            expect(editor).to_have_value(draft)


if __name__ == "__main__":
    unittest.main(verbosity=2)
