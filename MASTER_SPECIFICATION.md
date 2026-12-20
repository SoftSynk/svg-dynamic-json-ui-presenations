# Master specification · JSON contract v1.0

## Objective and boundary
Accept a JSON presentation, verify its structure and semantics, resolve data bindings, calculate responsive layout, emit native SVG, and preview/export locally. Reusable declarative components serve educational explanations, architecture, comparison, dashboards, roadmaps, executive summaries and feature showcases. The pure JavaScript engine renders locally without a backend or model call. The React/Tailwind studio and portable HTML editor share it. The Node CLI and Claude Code adapter also use it to export standalone HTML presentations.

## Requirements matrix
| ID | Requirement | Acceptance |
|---|---|---|
| R01 | Versioned JSON input | v1.0 Draft-07, unknown fields rejected, defaults resolved, invalid input preserves last valid output |
| R02 | Native SVG | portable XML, text/selectable where viewer supports, shapes/paths, no remote dependencies or foreignObject |
| R03 | Layout | responsive stacks, grids and cards reflow without silent clipping, dense flows preserve relationships, fixed diagrams use their authored viewport |
| R04 | Design | semantic tokens, light/dark, consistent readable typography, neutral panels, status accents only |
| R05 | Catalog | 27 component contracts with matching renderers and examples, including app mockups and fixed-coordinate diagrams, plus 40 glyphs |
| R06 | Data | numbers, structured chart/table/tree/flow data; explicit safe JSON Pointer bindings |
| R07 | Decks | ordered slides, title/subtitle, auto or minimum-aspect canvas, slide selection |
| R08 | Studio | editable JSON with highlight, live preview, catalog, dimensions, theme, reference comparison, token overrides, inspector, text alternative |
| R09 | Import/export | local JSON import/export, SVG, bounded PNG, standalone HTML deck export from Node and actionable errors |
| R10 | Reliability | input and resource limits; deterministic byte fixtures; independent schema/XML and browser verification |
| R11 | Extensibility | trusted component registry, generated schema/module, no changes to recursive core for ordinary new renderer types |
| R12 | Release | React build, dependency lock, cross-browser/accessibility and visual acceptance recorded before release |

## Architecture and source hierarchy
See `architecture/ARCHITECTURE.md`, `layout-engine/LAYOUT.md`, `design-system/DESIGN.md`, `specifications/JSON_CONTRACT.md`, `components/CATALOG.md`, `templates/README.md`, and `playground/README.md`. Canonical machine-readable files are authoritative. `rendering-engine/contract.generated.mjs` is generated; `examples/svg` are regression fixtures; `playground/offline.html` is generated. The public API accepts JSON strings or ordinary JSON objects. Validate every untrusted input, including files. No user CSS, arbitrary position expressions, executable templating, remote assets or untrusted plugins.

## Non-goals
Pixel-identical reproduction of a proprietary application; arbitrary SVG import, photographic media, editing nodes by drag and drop, interactive chart tooltips in exported SVG, real-time collaboration, auth, backend storage, automatic slide pagination or a dedicated PDF exporter, high-fidelity rich text typesetting, bidirectional text layout guarantees. Standalone HTML uses a browser print stylesheet that hides controls and keeps each slide together when space permits.

## Release evidence
The [1.0.1 release review](quality-assurance/REVIEW.md) records the scope and limitations of that release. The [screenshot review](quality-assurance/SCREENSHOT_REVIEW.md) covers the four reference decks. For a new candidate, follow the [testing guide](testing/README.md) and record the results in the [release checklist](checklists/RELEASE.md).
