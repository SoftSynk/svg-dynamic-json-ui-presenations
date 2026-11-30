"""Bundle the project's fixed ESM dependency graph into an offline HTML reference.

The browser runs this source directly. Vite independently builds the React studio.
"""
import argparse
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
MODULES = [
    "rendering-engine/contract.generated.mjs",
    "rendering-engine/icons.mjs",
    "rendering-engine/validate.mjs",
    "rendering-engine/primitives.mjs",
    "rendering-engine/components.mjs",
    "rendering-engine/index.mjs",
    "rendering-engine/transcript.mjs",
    "playground/shared.mjs",
    "playground/source.mjs",
    "playground/markup.mjs",
    "playground/app.mjs",
]


def bundle_modules():
    module_names = {}
    body = []
    for index, name in enumerate(MODULES):
        path = ROOT / name
        source = path.read_text(encoding="utf-8")
        exports = []

        def replace_import(match):
            target = (path.parent / match.group(2)).resolve()
            if target not in module_names:
                raise ValueError(f"{name} imports {target} before it is bundled")
            return f"const {{{match.group(1)}}}={module_names[target]};"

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
        source = re.sub(r"^export\s*\{([^}]+)\};?", replace_export_list, source, flags=re.M)
        source = re.sub(
            r"^export\s+(const|class|function|async function)\s+(\w+)",
            replace_export_declaration,
            source,
            flags=re.M,
        )
        if re.search(r"^(import|export)\s", source, re.M):
            raise ValueError(f"Unsupported ESM syntax in {name}")

        identifier = f"__studioModule{index}"
        module_names[path.resolve()] = identifier
        body.append(f"const {identifier}=(()=>{{\n{source}\nreturn {{{','.join(exports)}}};\n}})();")
    return "\n".join(body)


def embed_assets():
    assets = {}
    json_paths = [ROOT / "templates/registry.json", *sorted((ROOT / "examples/json").glob("*.json"))]
    for path in json_paths:
        assets[path.relative_to(ROOT).as_posix()] = json.loads(path.read_text(encoding="utf-8"))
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
    style = (ROOT / "playground/style.css").read_text(encoding="utf-8")
    if re.search(r"</style", style, re.I):
        raise ValueError("Style source contains an HTML style end tag")

    csp = (
        "default-src 'none'; "
        f"script-src {csp_hash(script)}; "
        f"style-src {csp_hash(style)}; "
        "img-src data: blob:; connect-src blob:; base-uri 'none'; form-action 'none'"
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
