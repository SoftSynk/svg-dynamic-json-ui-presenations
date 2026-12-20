# System architecture

The Studio library and the [agent interface](../docs/agent-interface.md) expose two document formats. JSON presentations use the native SVG pipeline below. Editable HTML sections use the [interactive runtime](../docs/interactive-studio.md). Each format has its own registry, validator and player.

## Presentation pipeline

```mermaid
flowchart TD
  A[JSON editor or local import] --> B[Parse and resource preflight]
  B --> C[Draft-07 validation]
  C --> D[Normalize defaults and pointer bindings]
  D --> E[Semantic checks]
  E --> F[Measure and compose layout]
  G[Registry and design tokens] --> C
  G --> F
  F --> H[SVG serializer]
  H --> I[Preview / SVG export]
  H --> J[Bounded canvas PNG export]
  E --> K[Accessible transcript]
  B -. error .-> L[Keep last valid preview]
  C -. error .-> L
  E -. error .-> L
  F -. error .-> L
```

| Module | Responsibility / interface |
|---|---|
| `contract.generated.mjs` | Trusted data: schema, component contracts, token sets, glyph names |
| `validate.mjs` | `parsePresentation(raw)`, `normalize(object)`, `resolveTheme`, typed path errors |
| `primitives.mjs` | Escaping, geometry, text measurement, stack/column composition, SVG shape helpers |
| `components.mjs` | Maps the registered component types to pure renderer functions |
| `blocks.mjs`, `data-views.mjs`, `relationships.mjs` | Shared SVG panels and cards, table/chart layouts, and flow/tree/timeline layouts |
| `diagram.mjs` | Renders fixed-coordinate artboards, resolves authored colors and maps check state to visible artwork and transcript labels |
| `graph.mjs` | Stable rank traversal shared by flow validation and layout, with edge labels used in the transcript |
| `index.mjs` | `renderJSON(raw,options)`, `renderPresentation(object,options)`, `renderNormalized(trusted,options)` |
| `transcript.mjs` | Text alternative for normalized document + slide |
| `studio/session.mjs` | Preview options, source validation and last successful render state shared by both studios |
| `studio/catalog.mjs` | Catalog groups, component entry generation, and reference asset naming |
| `studio/deck-file.mjs`, `studio/preview-html.mjs` | Node-side rendering and standalone HTML playback shared by the presentation CLI and Claude Code adapter |
| `studio/cli-files.mjs` | Node-only file reads and publication for the presentation, interactive and agent commands |
| `agent/service.mjs` | Command dispatch for the CLI and loopback API. The service accepts bytes and returns content. File paths stay in the CLI. |
| `frontend/interactive/authoring.mjs` | Compose an editable section and retain its validated document for diagnostics and playback |
| `frontend/interactive/components.mjs` | Create reusable blocks and the single-block documents shared by previews, thumbnail generation and offline checks |
| `design-system/studio.css` | Shared interface tokens and styles for controls, panels, focus and syntax |
| `playground/shared.mjs` | Browser file IO, bounded raster export, syntax tokens and draft storage |
| `playground/source.mjs` | Literal-preserving JSON formatting and localized theme edits |
| `frontend` | React state and Tailwind/HTML control shell; uses pure engine |
| `playground` | Native HTML reference shell and generated offline harness |

## Interactive HTML

The agent service expands compact input before passing a draft to `composeDocument`. The returned document comes from parsing the generated section. Both the CLI and the agent service use that document for unused-field warnings. `compose` remains the source-only API.

View state is separate from the editable source. The Studio compares the stored revision with the active preview before changing a saved view. The editor, frame and inline adapter share UTF-8 size limits in `source-json.mjs`. The inline adapter counts outstanding writes per view so a delayed host echo cannot replace a more recent selection while its save is pending.

## Presentation editor sequence
Each shell keeps the editor text, its most recent validated document, the requested viewport and the last successful SVG render. Source edits are debounced for 160 ms. View changes reuse the validated document. The slide picker and theme controls follow that document even if layout fails. The SVG, inspector, transcript and image exports describe the last successfully rendered slide. JSON export preserves the current editor text.

The browser stores one validated recovery draft per origin. A pending source edit is validated and saved when the page is hidden. Other open tabs update the availability of **Restore draft** while keeping the text the user is editing. When two tabs save, the last write owns the recovery slot. Recovery is best effort when browser storage is restricted. **Reset example** reloads the selected catalog source. The React studio compares screenshot decks with their original PNGs. Other React examples and all portable comparisons use the checked-in desktop light SVGs.

Both studios build their catalog from the template manifest and component registry. The React build includes the default example in its startup JavaScript and loads other example JSON when selected. The portable file embeds its library so it can open examples without a network connection. Its builder follows local module and CSS imports from the portable entry points and hashes the bundled script and stylesheet for the content security policy.


## Technical choices
- The SVG serializer runs in browsers and Node. Flow layouts use topological rank, with an ordered relationship list for dense graphs. Diagrams preserve authored coordinates.
- The React shell uses Tailwind for utility styles and Lucide for icons. Both studios import the same interface tokens and control styles. The rendering core uses native SVG path icons and has no dependencies.
- The runtime implements the Draft-07 keywords used by the canonical schema. The contract audit rejects unknown keywords. The independent Python check validates the schema and examples with a separate Draft-07 validator.
- The shared editor session reuses the validated document when the viewport or theme changes. The renderer recalculates layout for the selected slide. The viewport control reflows responsive components and scales fixed artboards. Display zoom scales the finished SVG.
- Trusted plugins only at build time. Add a registry contract, pure renderer and transcript support, then synchronize schema and fixtures. The JSON contract accepts only the registered types.

## Error boundaries and risks
Input validation reports a field path and a message. Layout and view errors can identify a component ID or the slide, width, or theme option. Unknown types, fields or versions, missing bindings, graph cycles and duplicate IDs fail validation. A validated document can still fail layout at a requested size or fail contrast checks with a theme override. Resource caps apply to raw and resolved values. Output is escaped and the source inspector displays it as inert text. Rows and grids reflow when a child needs more width. A component that still cannot fit in a single column reports an explicit layout error. Dense and labelled graphs preserve their relationships in a topology list. Deterministic text measurement uses approximate system font widths, so scripts that depend on complex shaping and bidirectional layout have limited support.
