"""Check the portable studio in memory and measure every checked-in SVG fixture."""

import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
INDEX = json.loads((ROOT / "examples/fixture-index.json").read_text())
OFFLINE = ROOT / "playground/offline.html"

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH"),
        headless=True,
    )
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_content(OFFLINE.read_text(), wait_until="domcontentloaded")
    status = page.locator("#status")
    canvas = page.locator("#canvas svg")
    title = canvas.locator("title").first
    expect(status).to_have_attribute("data-state", "valid")
    print("offline initial render passed", flush=True)

    original = canvas.get_attribute("viewBox")
    page.locator("#json").fill("{")
    expect(status).to_have_attribute("data-state", "invalid")
    expect(canvas).to_have_attribute("viewBox", original)
    page.locator("#reset").click()
    expect(status).to_have_attribute("data-state", "valid")
    print("invalid recovery passed", flush=True)

    page.locator("#examples").select_option("dashboard")
    expect(title).to_have_text("Platform overview")
    page.locator("#width").select_option("360")
    expect(canvas).to_have_attribute("width", "360")
    page.locator("#theme").select_option("dark")
    expect(canvas.locator("rect").first).to_have_attribute("fill", "#171717")
    page.locator("#compare").check()
    expect(page.locator("#reference")).to_be_visible()
    page.locator("#compare").uncheck()
    print("catalog, width, theme, reference passed", flush=True)

    page.locator("#examples").select_option("deck")
    expect(page.locator("#slide option")).to_have_count(3)
    page.locator("#slide").select_option("2")
    expect(title).to_have_text("Implementation sequence")
    page.locator("#width").select_option("840")
    expect(canvas).to_have_attribute("width", "840")
    page.locator("#aspect").select_option("1:1")
    expect(canvas).to_have_attribute("height", "840")
    print("slide and aspect passed", flush=True)

    page.set_viewport_size({"width": 390, "height": 844})
    page.locator("#themeToggle").click()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 2")
    print("mobile layout passed", flush=True)

    fixture_data = [{"name": entry["svg"], "svg": (ROOT / entry["svg"]).read_text()} for entry in INDEX]
    failures = page.evaluate(
        """fixtures => {
          const host = document.createElement('div');
          host.style.cssText = 'position:absolute;left:0;top:0;background:white';
          document.body.replaceChildren(host);
          const failures = [];
          for (const fixture of fixtures) {
            host.innerHTML = fixture.svg;
            const svg = host.querySelector('svg');
            const bounds = svg.getBoundingClientRect();
            for (const element of svg.querySelectorAll('text,rect,path,line,circle')) {
              const box = element.getBoundingClientRect();
              if (box.left < bounds.left - 2 || box.top < bounds.top - 2 ||
                  box.right > bounds.right + 2 || box.bottom > bounds.bottom + 2) {
                failures.push([fixture.name, element.tagName, element.textContent.slice(0, 40)]);
              }
            }
          }
          return failures;
        }""",
        fixture_data,
    )
    assert not failures, failures[:20]
    assert not errors, errors
    print(f"Chromium geometry passed: all {len(INDEX)} fixture SVGs; no page errors", flush=True)
    browser.close()
