# System architecture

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
  D --> K[Accessible transcript]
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
| `components.mjs` | Registry of pure renderer functions `(props,width,ctx,children,render) -> {height,svg}` |
| `index.mjs` | `renderJSON(raw,options)`, `renderPresentation(object,options)`, `renderNormalized(trusted,options)` |
| `transcript.mjs` | Text alternative for normalized document + slide |
| `playground/shared.mjs` | Evaluate, file IO, bounded raster export, syntax tokens, draft persistence |
| `playground/source.mjs` | Literal-preserving JSON formatting and localized theme edits |
| `frontend` | React state and Tailwind/HTML control shell; uses pure engine |
| `playground` | Native HTML reference shell and generated offline harness |

## Runtime sequence
`evaluate` parses once per debounced edit (160 ms), validates raw shape, normalizes defaults and bindings, resolves theme, selects/clamps slide, renders SVG and transcript. UI commits output only after success. Presentation state is separate from editor draft; invalid text does not destroy the last valid output. Changing view options rerenders the same document (aspect/theme overrides are preview-only). Export SVG/PNG uses last valid rendered selection; JSON export preserves current text, even invalid, for recovery. The shells autosave validated edits independently of preview rendering. Restore draft loads the most recent validated local edit on request. Storage is best effort. Reference baseline is the selected template's original desktop light SVG, not a computed diff.

## Technical choices
- Pure JS SVG serializer rather than React Flow: portable native SVG, deterministic output, dependency-free testing, no HTML graph nodes. DAG auto layout uses topological rank, not arbitrary coordinates; dense graphs degrade to a relationship list.
- React + Tailwind for the app shell, Lucide React for shell iconography; the core uses original curated 24×24 SVG path icons. No dependency in the rendering core.
- Small supported Draft-07 interpreter for portability. Canonical schema is standards-compliant; external validators independently check it. Unsupported schema keywords are rejected by the contract audit. Consider Ajv compiled standalone for a later expansion; do not silently diverge from schema.
- No global layout cache in baseline: measured warm rendering is fast for reference data. If profiling warrants, memoize normalized input by raw content hash; cache layout by slide ID + normalized content + width + theme + engine version; bounded LRU (32 entries) and clear after registry/token changes. No caching across untrusted origins.
- Content-driven width/height rather than fixed pixels or CSS transform scaling. Width is input to layout, CSS only scales the finished preview to fit available space; switch viewport control to actually reflow.
- Trusted plugins only at build time. Add a registry contract, pure renderer and transcript support, then synchronize schema and fixtures. Never load code declared in JSON. Major extensions may reorganize renderer registry into individual modules without altering engine interface.

## Error boundaries and risks
Input errors include a JSON path and message. Unknown types, fields or versions, missing bindings, graph cycles, duplicate IDs, incompatible theme colors, invalid sizes, and excessive height fail validation. Resource caps apply to raw and resolved values. Output is escaped and the source inspector displays it as inert text. Rows and grids reflow when a child needs more width. A component that still cannot fit in a single column reports an explicit layout error. Dense and labelled graphs preserve their relationships in a topology list. Deterministic text measurement uses approximate system font widths, so scripts that depend on complex shaping and bidirectional layout have limited support.
