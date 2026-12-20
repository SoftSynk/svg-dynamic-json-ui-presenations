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
        page_errors = []
        self.page.on("pageerror", lambda error: page_errors.append(str(error)))
        self.addCleanup(self.assertEqual, page_errors, [])
        self.page.goto(OFFLINE, wait_until="domcontentloaded")
        self.valid_preview()

    def valid_preview(self):
        expect(self.page.locator("#status")).to_have_attribute("data-state", "valid")

    def test_app_screen_patterns_can_be_edited_and_exported_offline(self):
        self.page.locator("#examples").select_option("app-screen-patterns")
        svg = self.page.locator("#canvas svg")
        expect(svg.locator("title")).to_have_text("App catalogue")
        self.page.locator("#slide").select_option(label="Four layouts for different tasks")
        expect(svg.locator("[data-wireframe]")).to_have_count(4)
        self.page.locator("#slide").select_option(label="App catalogue")
        source = self.page.locator("#json")
        self.page.locator("#width").select_option("360")
        source.fill(source.input_value().replace("Field Guide", "Trail Guide"))
        expect(svg.get_by_text("Trail Guide", exact=True)).to_be_visible()
        with self.page.expect_download() as downloaded:
            self.page.locator("#exportSvg").click()
        result = ElementTree.parse(downloaded.value.path()).getroot()
        self.assertEqual(result.attrib["width"], "360")
        self.assertIn("Trail Guide", list(result.itertext()))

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
        self.assertEqual(self.page.evaluate("key => localStorage.getItem(key)", STORAGE_KEY), draft)

    def test_quota_failure_without_previous_draft(self):
        self.check_failed_save(None)

    def test_quota_failure_with_previous_draft(self):
        self.check_failed_save((ROOT / "examples/json/bindings.json").read_text())

    def check_failed_save(self, earlier):
        editor = self.page.locator("#json")
        restore = self.page.locator("#restore")
        initial = editor.input_value()
        if earlier is not None:
            editor.fill(earlier)
            expect(restore).to_be_enabled()
        discard = False
        dialogs = []

        def answer(dialog):
            dialogs.append(dialog.message)
            if discard:
                dialog.accept()
            else:
                dialog.dismiss()

        self.page.on("dialog", answer)
        raw = json.dumps({**json.loads(initial), "title": "Keep the pending source"})
        self.page.evaluate("""([key, raw]) => {
          const write = Storage.prototype.setItem;
          window.failDraftWrite = true;
          Storage.prototype.setItem = function (name, value) {
            if (window.failDraftWrite && name === key) throw new DOMException('Storage is full', 'QuotaExceededError');
            write.call(this, name, value);
          };
          const editor = document.querySelector('#json');
          editor.value = raw;
          editor.dispatchEvent(new InputEvent('input', {bubbles: true}));
          document.querySelector('#reset').click();
        }""", [STORAGE_KEY, raw])
        warning = self.page.locator("#draftWarning")
        expect(warning).to_be_visible()
        expect(editor).to_have_value(raw)
        expect(self.page.locator("#canvas svg title")).to_have_text("Keep the pending source")
        self.assertEqual(len(dialogs), 1)
        self.assertIn("Discard the edit", dialogs[0])
        if earlier is None:
            expect(restore).to_be_disabled()
        else:
            expect(restore).to_be_enabled()
            restore.click()
            expect(editor).to_have_value(raw)
        self.assertEqual(self.page.evaluate("key => localStorage.getItem(key)", STORAGE_KEY), earlier)
        with self.page.expect_download() as downloaded:
            self.page.locator("#exportJson").click()
        self.assertEqual(Path(downloaded.value.path()).read_bytes(), raw.encode("utf-8"))
        expect(warning).to_be_visible()

        discard = True
        self.page.locator("#reset").click()
        expect(editor).to_have_value(initial)
        expect(warning).to_be_hidden()
        self.assertEqual(self.page.evaluate("key => localStorage.getItem(key)", STORAGE_KEY), earlier)
        if earlier is not None:
            restore.click()
            expect(editor).to_have_value(earlier)

        prompt_count = len(dialogs)
        editor.fill(raw)
        expect(warning).to_be_visible()
        self.page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide'))")
        self.page.evaluate("window.failDraftWrite = false")
        self.page.locator("#reset").click()
        expect(editor).to_have_value(initial)
        expect(warning).to_be_hidden()
        self.assertEqual(self.page.evaluate("key => localStorage.getItem(key)", STORAGE_KEY), raw)
        restore.click()
        expect(editor).to_have_value(raw)
        self.assertEqual(len(dialogs), prompt_count)

    def test_replaced_draft_can_be_recovered_after_import(self):
        editor = self.page.locator("#json")
        recover = self.page.get_by_role("button", name="Recover previous draft")
        saved = (ROOT / "examples/json/bindings.json").read_text()
        imported = (ROOT / "examples/json/deck.json").read_text()
        expect(recover).to_be_hidden()
        editor.fill(saved)
        expect(self.page.locator("#restore")).to_be_enabled()
        self.page.reload()
        self.page.locator("#restore").click()
        expect(editor).to_have_value(saved)
        self.page.locator("#import").set_input_files(str(ROOT / "examples/json/deck.json"))
        expect(editor).to_have_value(imported)
        edited = json.dumps({**json.loads(imported), "title": "Edited import"})
        editor.fill(edited)
        expect(self.page.locator("#canvas svg title")).not_to_be_empty()
        recover.click()
        expect(editor).to_have_value(saved)
        recover.click()
        expect(editor).to_have_value(edited)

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

    def test_token_pickers_edit_the_document_palette_in_the_opposite_preview(self):
        palettes = json.loads((ROOT / "design-system/tokens.json").read_text())
        document = json.loads((ROOT / "examples/json/bindings.json").read_text())
        editor = self.page.locator("#json")
        preview_theme = self.page.locator("#theme")
        background = self.page.locator("#canvas svg > rect")
        picker = self.page.get_by_label("info color", exact=True)
        self.page.get_by_text("Theme tokens", exact=True).click()

        for theme, opposite, override in (("light", "dark", "#1e40af"), ("dark", "light", "#a5d0ff")):
            with self.subTest(document_theme=theme):
                preview_theme.select_option("document")
                editor.fill(json.dumps({**document, "theme": theme, "tokens": {}}))
                expect(background).to_have_attribute("fill", palettes[theme]["canvas"])
                preview_theme.select_option(opposite)
                expect(background).to_have_attribute("fill", palettes[opposite]["canvas"])
                expect(picker).to_have_value(palettes[theme]["info"])

                picker.fill(override)
                expect(self.page.locator("#status")).to_have_attribute("data-state", "invalid")
                self.assertIsNone(editor.get_attribute("aria-invalid"))
                expect(picker).to_have_value(override)
                self.assertEqual(json.loads(editor.input_value())["tokens"], {"info": override})

                preview_theme.select_option("document")
                self.valid_preview()
                expect(picker).to_have_value(override)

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
        self.page.locator("#themeToggle").click()
        expect(self.page.locator("html")).to_have_attribute("data-theme", "dark")
        self.assertTrue(self.page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 2"))

    def test_slide_controls_and_invalid_edit_preserve_the_displayed_artwork(self):
        self.page.locator("#examples").select_option("deck")
        self.page.locator("#slide").select_option("2")
        canvas = self.page.locator("#canvas svg")
        expect(canvas.locator("title")).to_have_text("Implementation sequence")
        self.page.locator("#width").select_option("840")
        self.page.locator("#aspect").select_option("1:1")
        self.page.locator("#theme").select_option("dark")
        expect(canvas).to_have_attribute("width", "840")
        expect(canvas).to_have_attribute("height", "840")
        expect(canvas.locator("rect").first).to_have_attribute("fill", "#171717")

        artwork = canvas.evaluate("svg => svg.outerHTML")
        self.page.locator("#json").fill("{")
        expect(self.page.locator("#status")).to_have_attribute("data-state", "invalid")
        self.assertEqual(canvas.evaluate("svg => svg.outerHTML"), artwork)
        self.page.once("dialog", lambda dialog: dialog.accept())
        self.page.locator("#reset").click()
        self.valid_preview()

    def test_reset_confirms_replacement_of_unfinished_source(self):
        editor = self.page.locator("#json")
        initial = editor.input_value()
        draft = (ROOT / "examples/json/bindings.json").read_text()
        editor.fill(draft)
        expect(self.page.locator("#canvas svg title")).to_have_text("Runtime data binding")
        editor.fill('{"unfinished":')
        expect(self.page.locator("#status")).to_have_attribute("data-state", "invalid")

        messages = []

        def keep_editing(dialog):
            messages.append(dialog.message)
            dialog.dismiss()

        self.page.once("dialog", keep_editing)
        self.page.locator("#reset").click()
        self.assertEqual(len(messages), 1)
        self.assertIn("The current JSON is invalid", messages[0])
        expect(editor).to_have_value('{"unfinished":')

        self.page.once("dialog", lambda dialog: dialog.accept())
        self.page.locator("#reset").click()
        expect(editor).to_have_value(initial)
        self.page.locator("#restore").click()
        expect(editor).to_have_value(draft)

    def test_mobile_diagram_checks_adapt_to_both_dimensions_and_resize(self):
        mobile = self.browser.new_context(
            viewport={"width": 320, "height": 760}, is_mobile=True, has_touch=True, offline=True
        )
        self.addCleanup(mobile.close)
        page = mobile.new_page()
        page.goto(OFFLINE)
        page.locator("#examples").select_option("engineering-reference")
        page.locator("#slide").select_option("13")
        wide = page.get_by_role("checkbox", name="Required tests passed", exact=True)
        expect(wide).to_have_count(1)
        expect(page.locator("#checkControls")).to_have_class("diagram-check-list")
        wide.tap()
        expect(page.locator("#transcript")).to_contain_text("Required tests passed (unchecked)")

        page.get_by_role("button", name="Editor", exact=True).tap()
        expect(page.locator("#sourcePanel")).to_be_visible()
        expect(page.locator("#previewPanel")).to_be_hidden()
        page.locator("#json").fill(json.dumps({
            "version": "1.0", "title": "Review", "slides": [{"id": "slide", "root": {
                "id": "diagram", "type": "diagram", "props": {
                    "width": 400, "height": 240, "fullBleed": True,
                    "checks": [{"id": "review", "label": "Review complete", "x": 10, "y": 10,
                                "width": 48, "height": 120}],
                    "elements": [{"type": "text", "text": "Review complete", "x": 10, "y": 30, "size": 20}],
                },
            }}],
        }))
        expect(page.locator("#status")).to_have_attribute("data-state", "valid")
        page.get_by_role("button", name="Preview", exact=True).tap()
        expect(page.locator("#previewPanel")).to_be_visible()
        expect(page.locator("#sourcePanel")).to_be_hidden()
        page.locator("#width").select_option("840")
        narrow = page.get_by_role("checkbox", name="Review complete", exact=True)
        expect(narrow).to_have_count(1)
        expect(page.locator("#checkControls")).to_have_class("diagram-check-list")
        target = narrow.bounding_box()
        self.assertGreaterEqual(min(target["width"], target["height"]), 44)
        narrow.focus()
        narrow.press("Space")
        expect(narrow).not_to_be_checked()
        expect(page.locator("#transcript")).to_contain_text("Review complete (unchecked)")
        page.set_viewport_size({"width": 660, "height": 760})
        expect(page.locator("#checkControls")).to_have_class("diagram-controls")
        expect(narrow).to_have_count(1)
        expect(narrow).to_be_focused()
        page.keyboard.press("Space")
        expect(page.locator("#transcript")).to_contain_text("Review complete (checked)")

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

        # Restore the downloaded JSON through the native file input after switching decks.
        self.page.locator("#examples").select_option("bindings")
        expect(self.page.locator("#canvas svg title")).to_have_text("Runtime data binding")
        self.page.locator("#import").set_input_files(
            {"name": "presentation.json", "mimeType": "application/json", "buffer": files["Json"]}
        )
        expect(self.page.locator("#json")).to_have_value(files["Json"].decode("utf-8"))
        expect(self.page.locator("#canvas svg title")).to_have_text(svg.find("{http://www.w3.org/2000/svg}title").text)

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

    def test_failed_example_selection_is_visible_in_the_mobile_preview(self):
        mobile = self.browser.new_context(
            viewport={"width": 360, "height": 800}, is_mobile=True, has_touch=True
        )
        self.addCleanup(mobile.close)
        page = mobile.new_page()
        with self.loopback_preview() as base_url:
            page.goto(base_url)
            title = page.locator("#canvas svg title")
            expect(title).to_have_text("AI system architecture")
            route = "**/examples/json/dashboard.json"
            page.route(route, lambda request: request.abort())
            chooser = page.locator("#examples")
            chooser.select_option("dashboard")
            error = page.get_by_role("alert").filter(has_text="Could not load")
            expect(error).to_be_visible()
            expect(error).to_contain_text("Platform overview")
            expect(page.locator("#sourcePanel")).to_be_hidden()
            expect(chooser).to_have_value("architecture")
            expect(title).to_have_text("AI system architecture")

            page.unroute(route)
            chooser.select_option("dashboard")
            expect(title).to_have_text("Platform overview")
            expect(error).to_have_count(0)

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
            latest = json.dumps({**json.loads(draft), "title": "Newer source from the second tab"})
            editor.fill(latest)
            expect(second.locator("#canvas svg title")).to_have_text("Newer source from the second tab")
            first.locator("#reset").click()
            expect(first.locator("#json")).to_have_value(original_source)
            expect(restore).to_be_enabled()
            first.locator("#restore").click()
            expect(first.locator("#json")).to_have_value(latest)
            expect(editor).to_have_value(latest)


if __name__ == "__main__":
    unittest.main(verbosity=2)
