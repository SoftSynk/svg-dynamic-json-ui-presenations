"""Bundle the portable studio's local source graph into a self-contained HTML file.

The browser runs this source directly. Vite independently builds the React studio.
"""
import argparse
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
MODULE_ROOTS = {"playground", "rendering-engine", "studio"}
STYLE_ROOTS = {"playground", "design-system"}


def local_source(parent, specifier, extension, allowed_roots):
    target = (parent.parent / specifier).resolve()
    if (not specifier.startswith(("./", "../")) or not target.is_relative_to(ROOT)
            or target.suffix != extension or target.relative_to(ROOT).parts[0] not in allowed_roots):
        raise ValueError(f"Unsupported source import {specifier} in {parent.relative_to(ROOT)}")
    return target


def bundle_modules():
    module_names = {}
    visiting = set()
    body = []

    def bundle(path):
        if path in module_names:
            return module_names[path]
        name = path.relative_to(ROOT)
        if path in visiting:
            raise ValueError(f"Circular module import in {name}")
        visiting.add(path)
        source = path.read_text(encoding="utf-8")
        exports = []

        def replace_import(match):
            target = local_source(path, match.group(2), ".mjs", MODULE_ROOTS)
            bindings = re.sub(r"\s+as\s+", ": ", match.group(1))
            return f"const {{{bindings}}}={bundle(target)};"

        def replace_export_list(match):
            exports.extend(value.strip() for value in match.group(1).split(",") if value.strip())
            return ""

        def replace_export_declaration(match):
            exports.append(match.group(2))
            return f"{match.group(1)} {match.group(2)}"

        source = re.sub(
            r"""^import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"];?""",
            replace_import,
            source,
            flags=re.M,
        )
        source = re.sub(r"^export\s*\{([^}]+)\};?[ \t]*$", replace_export_list, source, flags=re.M)
        source = re.sub(
            r"^export\s+(const|class|function|async function)\s+(\w+)",
            replace_export_declaration,
            source,
            flags=re.M,
        )
        if re.search(r"^(import|export)\s", source, re.M):
            raise ValueError(f"Unsupported ESM syntax in {name}")

        identifier = f"__studioModule{len(module_names)}"
        visiting.remove(path)
        module_names[path] = identifier
        body.append(f"const {identifier}=(()=>{{\n{source}\nreturn {{{','.join(exports)}}};\n}})();")
        return identifier

    bundle(ROOT / "playground/app.mjs")
    return "\n".join(body)


def bundle_styles(path, ancestors=()):
    if path in ancestors:
        raise ValueError(f"Circular stylesheet import in {path.relative_to(ROOT)}")
    source = path.read_text(encoding="utf-8")

    def replace_import(match):
        target = local_source(path, match.group(1), ".css", STYLE_ROOTS)
        return bundle_styles(target, (*ancestors, path))

    source = re.sub(r"""^@import[ \t]+['"]([^'"]+)['"];[ \t]*$""", replace_import, source, flags=re.M)
    if re.search(r"^\s*@import\b", source, re.M):
        raise ValueError(f"Unsupported stylesheet import in {path.relative_to(ROOT)}")
    return source


def embed_assets():
    assets = {}
    json_paths = [ROOT / "templates/registry.json", *sorted((ROOT / "examples/json").glob("*.json"))]
    for path in json_paths:
        raw = path.read_text(encoding="utf-8")
        assets[path.relative_to(ROOT).as_posix()] = raw if path.name.endswith("-reference.json") else json.loads(raw)
    for path in sorted((ROOT / "examples/svg").glob("*--840--light.svg")):
        assets[path.relative_to(ROOT).as_posix()] = path.read_text(encoding="utf-8")
    return json.dumps(assets, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")


def csp_hash(source):
    digest = b64encode(sha256(source.encode("utf-8")).digest()).decode("ascii")
    return f"'sha256-{digest}'"


def build_offline():
    script = f"globalThis.__studioAssets={embed_assets()};\n{bundle_modules()}"
    # Escaping literal closing tags protects the surrounding HTML raw text element.
    script = re.sub(r"</(?=script)", lambda _: r"<\/", script, flags=re.I)
    style = bundle_styles(ROOT / "playground/style.css")
    if re.search(r"</style", style, re.I):
        raise ValueError("Style source contains an HTML style end tag")

    csp = (
        "default-src 'none'; "
        f"script-src {csp_hash(script)}; "
        f"style-src {csp_hash(style)}; "
        "font-src data:; img-src data: blob:; base-uri 'none'; form-action 'none'"
    )
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="{csp}">
  <title>Visual Studio · Offline</title>
  <style>{style}</style>
</head>
<body>
  <div id="studio"></div>
  <script>{script}</script>
</body>
</html>
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify the packaged file is current")
    arguments = parser.parse_args()
    output = ROOT / "playground/offline.html"
    encoded = build_offline().encode("utf-8")
    if arguments.check:
        if not output.is_file() or output.read_bytes() != encoded:
            parser.exit(1, "Offline HTML is out of date. Run python scripts/build-offline.py.\n")
        print(f"Offline HTML is current ({len(encoded)} bytes)")
        return

    output.write_bytes(encoded)
    print(f"Offline HTML bytes: {len(encoded)}")


if __name__ == "__main__":
    main()
