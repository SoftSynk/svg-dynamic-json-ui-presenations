"""Check the portable studio export bytes in memory under the bundled CSP."""

import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH"),
        headless=True,
    )
    page = browser.new_page()
    page.set_content((ROOT / "playground/offline.html").read_text(), wait_until="domcontentloaded")
    expect(page.locator("#status")).to_have_attribute("data-state", "valid")

    page.evaluate(
        """() => {
          const blobs = new Map();
          const create = URL.createObjectURL.bind(URL);
          URL.createObjectURL = blob => {
            const url = create(blob);
            blobs.set(url, blob);
            return url;
          };
          const records = document.createElement('div');
          records.id = 'test-export-records';
          records.hidden = true;
          document.body.append(records);
          HTMLAnchorElement.prototype.click = async function () {
            const data = new Uint8Array(await blobs.get(this.href).arrayBuffer());
            const record = document.createElement('i');
            record.dataset.extension = this.download.split('.').at(-1);
            record.textContent = JSON.stringify({
              name: this.download, length: data.length, head: [...data.slice(0, 8)],
            });
            records.append(record);
          };
        }"""
    )
    records = page.locator("#test-export-records")
    for button, extension in [("exportSvg", "svg"), ("exportJson", "json"), ("exportPng", "png")]:
        page.locator("#" + button).click()
        expect(records.locator(f'[data-extension="{extension}"]')).to_be_attached()

    results = [json.loads(text) for text in records.locator("i").all_text_contents()]
    assert len(results) == 3 and all(result["length"] > 100 for result in results), results
    png = next(result for result in results if result["name"].endswith(".png"))
    assert png["head"] == [137, 80, 78, 71, 13, 10, 26, 10]
    print("Export encoding passed (captured blob bytes):", json.dumps(results), flush=True)

    page.locator("#import").set_input_files(str(ROOT / "examples/json/bindings.json"))
    expect(page.locator("#canvas svg title").first).to_have_text("Runtime data binding")
    print("JSON import passed", flush=True)
    browser.close()
