# Template registry

`registry.json` maps each reusable named template to a valid source JSON, reference SVG, title, category, slide count. Templates are ordinary presentation documents, not special renderer types. Clone them, modify props or data bindings, validate, and render. Do not add one-off render paths for specific subject matter.

| Example | Purpose / visual target |
|---|---|
| architecture | Top-down diagram with branching nodes and responsibilities table |
| comparison | Parallel comparison cards + criteria table |
| dashboard | Three KPIs, line chart, progress rows |
| roadmap | Ordered milestones, readable timeline |
| hierarchy | Indented file/domain hierarchy, code panel |
| executive | Hero, decision cards, summary and aspect min |
| features | 3-column capability cards, responsive 1-column mobile |
| editorial | Narrative, section text, table and warning |
| analytics | Multi-series grouped bars, pie, signed area chart |
| bindings | JSON Pointer driven metrics and chart; update data without layout edits |
| composition | Basic cards, arrows, branches and primitive composition |
| deck | Three-slide executive, comparison and roadmap document |

`examples/fixture-index.json` enumerates 90 generated SVG references including per-component outputs, desktop/mobile variants, and dark desktop for complete examples. Desktop reference width 840, mobile 360. Use rendered outputs as baseline design targets, not independently authored guarantees. Every component has its own `component-<type>.json` input and two output widths. All example numeric values are synthetic. See `components/CATALOG.md` for component-level acceptance.
