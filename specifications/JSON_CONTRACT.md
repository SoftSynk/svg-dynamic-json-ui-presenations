# JSON contract and normalization

The canonical schema uses JSON Schema Draft-07. The runtime implements the keywords this schema uses. `components/registry.json` defines each component's props schema, defaults, whether children are accepted and one valid example. `scripts/sync-contract.mjs` rebuilds node alternatives and generated JS. Input example:

```json
{"version":"1.0","title":"Overview","theme":"light","data":{"requests":1250},"slides":[{"id":"s1","aspect":"auto","root":{"id":"n1","type":"metric","props":{"label":"Requests","value":0},"bind":{"value":"/requests"}}}]}
```

| Document property | Meaning |
|---|---|
| `version` | Required literal `1.0`; other versions fail |
| `title` | Required, document title, ≤200 characters; used on first slide unless slide title overrides |
| `theme` | light/dark; default light |
| `tokens` | optional object containing nine allowlisted #RRGGBB theme color overrides |
| `data` | optional JSON object; pointer binding source; arbitrary values only as data, not executable |
| `slides` | required array of 1–20 slides, unique IDs |
| slide `id` | required identifier; letters first, then alphanumeric/underscore/hyphen, ≤64 |
| slide `title`, `subtitle` | optional header content; later slides without title omit the header title |
| slide `aspect` | auto/16:9/4:3/1:1; default auto; minimum canvas height, not cropping |
| slide `root` | required node |
| node `id`, `type`, `props` | required, globally unique node IDs across document, registered type and strict props |
| node `children` | required array for container types, forbidden for leaves; 0–50 |
| node `bind` | optional mapping from existing allowed prop keys to nonempty RFC 6901 JSON pointers into `data`; required props still need fallback values in raw input |

The raw document must pass the schema before normalization. For each component, the engine applies defaults, overlays the supplied props, then resolves declared bindings. No inherited child properties (except document theme and inherited SVG font). Binding values are copied, revalidated against component schema, and semantic checks run on resolved values. Missing pointer, reserved key, wrong type or invalid value fails; never silently uses fallback if binding is declared but missing. Escape `~` as `~0` and `/` as `~1`. Arrays support zero-based RFC 6901 indices. Source JSON remains unchanged and normalized output strips bindings and data. Re-normalize the original document when data changes.

An `app-screen` with `wireframe` requires an empty `children` array and accepts only `caption` and `note` alongside the layout name. On a detailed screen, an `activeNav` index must point to an entry in `navigation`. A record list's `activeTab` must point to an entry in `tabs`. The choices are zero-based and depict the selected state in the SVG and transcript.

The JavaScript object API accepts ordinary data objects containing JSON values and dense arrays, including ordinary values from another JavaScript realm. Accessor properties, sparse arrays, custom prototypes, and symbol keys fail input validation. Cumulative property names are limited to 262,144 UTF-16 code units. The engine applies the resolved document budget before validating component properties against their schemas or copying values used in multiple bindings. Use the JSON text API for imported or otherwise untrusted serialized input. Numeric fields use JavaScript `Number`. Use a string in a metric or table cell when a displayed integer needs exact digits beyond the safe-integer range.

## Semantic rules and bounds
| Scope | Limit / check |
|---|---|
| raw UTF-8 | up to 256 KiB for JSON text. The raw and normalized structures each allow depth up to 40, 20,000 visited values and 60,000 UTF-16 code units across string values |
| component tree | ≤200 nodes, depth ≤10; raw keys `__proto__`, `constructor`, `prototype` rejected anywhere |
| identifiers | unique slide IDs and global component IDs; valid XML Unicode and finite numbers |
| tables | 1–8 columns, ≤40 rows, each row length equals columns; scalar/null cells |
| charts | 1–6 uniquely keyed series, 1–100 points, exact value keys, finite ±1e12; pie one series, 1–6 nonnegative categories, positive sum |
| graphs | ≤30 nodes, ≤60 edges, unique IDs/edge pairs, existing endpoints, acyclic; labeled/dense fallback |
| trees | ≤80 items, unique IDs, parent references present or null, no cycles |
| canvas | width integer 320–1440, max height 24,000. The original-size view uses the root diagram's authored width. |
| diagrams | authored canvas up to 2048 × 4096, up to 240 elements, up to 12 checks. A full-bleed diagram occupies the slide root. |
| themes | theme roles `text`, `muted`, `success`, `warning`, `danger` and `info` must each meet 4.5:1 against both canvas and surface |

The schema validates shape; runtime supplements resource and cross-field checks. A schema-valid document can fail semantic/layout checks. Unknown fields are rejected rather than stripped, so mistakes remain visible. The reference renderer handles restricted Markdown as line headings, bullets, and plain text, no HTML/links/emphasis interpretation. Code is literal, no execution or syntax coloring in SVG.

`renderJSON` and `renderPresentation` accept `width: 'original'`. For a full-bleed root diagram this selects its authored width. Other slides use the 840 px default. Use the diagram’s own text elements for visible titles. The slide’s title remains the SVG accessible name and the navigation label. A full-bleed diagram’s optional `description` supplies the root SVG description. Both full-bleed and inline diagram descriptions appear in the text transcript.

## Versioning and migration
v1.0 rejects unknown versions. Add optional props compatibly only if old output unaffected; use new major version for removals/changed semantics. Keep migrations pure and explicit, e.g. `migrateV1ToV2` before target validation, with fixtures preserving semantics. No silent coercion or implicit version guessing. `examples/invalid/` contains schema-invalid and semantic-invalid inputs; some pass Draft-07 intentionally and must fail runtime.
