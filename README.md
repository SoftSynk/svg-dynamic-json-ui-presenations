# Visual Studio — JSON-driven SVG presentation system

A self-contained frontend engineering handover and reference implementation. It converts versioned JSON into portable SVG, with responsive composition and deterministic styling. No backend, LLM, prompt generation or API credentials.

## Start here

1. **Open `playground/offline.html` in a modern browser.** This is a single-file, dependency-free playground with embedded example JSON and reference SVGs. Clipboard/draft persistence depend on browser policy for file origins; use localhost for full browser capabilities.
2. Alternatively, from this directory run `npm run preview` (Node 22+, no install), then visit `http://127.0.0.1:4173`. This serves static files on loopback only, not an application backend.
3. To use React + JavaScript + Tailwind: `cd frontend`, `npm install`, `npm run dev`. The React shell uses the identical rendering engine. Run `npm run build` before deployment. See verification limits below.
4. Run `npm run check` in the root to audit contracts and execute deterministic fixture, security, normalization and runtime tests. `npm run fixtures` regenerates SVG outputs; review diffs before accepting new baselines. `python scripts/build-offline.py` rebuilds the standalone playground.

## Handover order for Codex

Read [AGENTS.md](AGENTS.md) → [MASTER_SPECIFICATION.md](MASTER_SPECIFICATION.md) → [development/IMPLEMENTATION.md](development/IMPLEMENTATION.md). Use [quality-assurance/REVIEW.md](quality-assurance/REVIEW.md) for verified checks and remaining release gates. The reference core is already implemented; extend rather than replace it.

| Area | Source of truth |
|---|---|
| Component vocabulary, defaults and props | `components/registry.json` |
| Versioned document contract | `schemas/presentation.schema.json` |
| Palette, sizes, spacing | `design-system/tokens.json` |
| Runtime renderer and validation | `rendering-engine/` |
| Examples and visual targets | `templates/registry.json`, `examples/fixture-index.json` |
| Playground | `playground/` and `frontend/` |
| Tests | `testing/` |

**Design scope:** this is an independent approximation of the neutral, compact, card-based visual language discussed in chat. It is not a reproduction of any proprietary UI renderer. All presentation content is native SVG (no foreignObject); the editor is HTML. The data-driven renderer uses 24 component types and 40 original outline glyphs; no per-presentation templates or AI are required at runtime. Layout uses flow content rather than fixed slides: aspect ratios specify a minimum height, with overflow expanding the canvas.

**Verification:** core/contract checks and independent schema/XML parsing passed; desktop Chromium preview was observed. The npm registry was unreachable, so the React/Tailwind dependency installation and production build were not executed here. Offline Chromium smoke and intercepted export-byte tests passed; actual download UI is a manual gate. Detailed status is in REVIEW.md. Cross-browser, screen-reader, production performance and release build remain explicit Codex gates.
