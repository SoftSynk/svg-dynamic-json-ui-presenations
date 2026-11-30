# Master specification · v1.0

## Objective and boundary
Accept a JSON presentation, verify its structure and semantics, resolve data bindings, calculate responsive layout, emit native SVG, and preview/export locally. Reusable declarative components serve educational explanations, architecture, comparison, dashboards, roadmaps, executive summaries and feature showcases. No LLM/backend. React/Tailwind is the production shell; dependency-free HTML playground is the portable reference harness. Neither shell owns the visual renderer.

## Requirements matrix
| ID | Requirement | Acceptance |
|---|---|---|
| R01 | Versioned JSON input | v1.0 Draft-07, unknown fields rejected, defaults resolved, invalid input preserves last valid output |
| R02 | Native SVG | portable XML, text/selectable where viewer supports, shapes/paths, no remote dependencies or foreignObject |
| R03 | Layout | recursive stack/grid/card, deterministic measurement, mobile reflow, flow fallback, no silent clipping |
| R04 | Design | semantic tokens, light/dark, consistent readable typography, neutral panels, status accents only |
| R05 | Catalog | 24 component contracts with matching renderers and examples; 40 glyphs |
| R06 | Data | numbers, structured chart/table/tree/flow data; explicit safe JSON Pointer bindings |
| R07 | Decks | ordered slides, title/subtitle, auto or minimum-aspect canvas, slide selection |
| R08 | Studio | editable JSON with highlight, live preview, catalog, dimensions, theme, reference comparison, token overrides, inspector, text alternative |
| R09 | Import/export | local JSON import/export, SVG, bounded PNG; meaningful failure messages |
| R10 | Reliability | input and resource limits; deterministic byte fixtures; independent schema/XML and browser verification |
| R11 | Extensibility | trusted component registry, generated schema/module, no changes to recursive core for ordinary new renderer types |
| R12 | Release | React build, dependency lock, cross-browser/accessibility and visual acceptance recorded before release |

## Architecture and source hierarchy
See `architecture/ARCHITECTURE.md`, `layout-engine/LAYOUT.md`, `design-system/DESIGN.md`, `specifications/JSON_CONTRACT.md`, `components/CATALOG.md`, `templates/README.md`, and `playground/README.md`. Canonical machine-readable files are authoritative. `rendering-engine/contract.generated.mjs` is generated; `examples/svg` are regression fixtures; `playground/offline.html` is generated. The public API accepts JSON strings or ordinary JSON objects. Validate every untrusted input, including files. No user CSS, arbitrary position expressions, executable templating, remote assets or untrusted plugins.

## Non-goals
Pixel-identical reproduction of a proprietary application; arbitrary SVG import, photographic media, editing nodes by drag and drop, interactive chart tooltips in exported SVG, real-time collaboration, auth, backend storage, slide pagination/print PDF, high-fidelity rich text typesetting, bidirectional text layout guarantees. These may be separate versioned enhancements after this stage.

## Ready-to-implement baseline
Core runtime, example library, standalone preview and React shell are included. This is a reference implementation plus a detailed autonomous development handover. Release certification requires the remaining gates in `quality-assurance/REVIEW.md`; do not imply the unexecuted React build or cross-browser tests passed.
