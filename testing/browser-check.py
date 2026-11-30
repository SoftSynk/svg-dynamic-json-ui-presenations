"""Independently verify canonical Draft-07 examples and native SVG fixture XML."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import xml.etree.ElementTree as ET

from jsonschema import Draft7Validator


ROOT = Path(__file__).resolve().parents[1]
SVG = "{http://www.w3.org/2000/svg}"
SVG_TAGS = {"svg", "title", "desc", "g", "rect", "path", "line", "circle", "text"}


def load_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def check_contracts():
    schema = load_json(ROOT / "schemas/presentation.schema.json")
    Draft7Validator.check_schema(schema)
    validator = Draft7Validator(schema)
    documents = sorted((ROOT / "examples/json").glob("*.json"))
    for path in documents:
        validator.validate(load_json(path))

    fixtures = sorted((ROOT / "examples/svg").glob("*.svg"))
    index = load_json(ROOT / "examples/fixture-index.json")
    assert {ROOT / entry["svg"] for entry in index} == set(fixtures), "SVG fixture index drift"
    references = sorted((ROOT / "reference-assets").rglob("*.svg"))
    for path in fixtures + references:
        source = path.read_bytes()
        assert b"<!DOCTYPE" not in source and b"<!ENTITY" not in source, path
        root = ET.fromstring(source)
        assert root.tag == SVG + "svg", path
        for element in root.iter():
            assert element.tag.removeprefix(SVG) in SVG_TAGS, (path, element.tag)
            for key, value in element.attrib.items():
                name = key.rsplit("}", maxsplit=1)[-1].lower()
                assert not name.startswith("on") and name not in {"href", "src"}, (path, key)
                assert "url(" not in value.lower(), (path, key)

    print(f"Schema/XML passed: {len(documents)} documents, {len(fixtures)} fixture SVGs "
          f"and {len(references)} reference SVGs", flush=True)


def run_smoke_checks():
    env = os.environ.copy()
    if "CHROMIUM_PATH" not in env:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as playwright:
            env["CHROMIUM_PATH"] = playwright.chromium.executable_path
    for name in ("browser-smoke.py", "export-smoke.py"):
        subprocess.run([sys.executable, str(ROOT / "testing" / name)],
                       check=True, timeout=120, env=env)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--contracts-only", action="store_true", help="Skip the historical portable Chromium smoke checks")
    args = parser.parse_args()
    check_contracts()
    if not args.contracts_only:
        run_smoke_checks()
