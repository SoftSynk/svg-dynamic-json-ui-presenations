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
| decision-question | One decision as a question, optional sketch, recommended option first and the reason; the shape `show_question` produces |
| deck | Three-slide executive, comparison and roadmap document |
| app-screen-patterns | Detailed app catalogue and a responsive comparison of four layout wireframes |
| illustrated-architecture | Three editable vector illustrations explaining one database, durable evidence and rebuildable views |
| engineering-reference | 19 illustrated slides from the engineering harness and architecture references |
| visual-reference | Six screenshot-based slides showing visual components and layout patterns |
| architecture-patterns-reference | 19 screenshot-based slides on architecture, audits and translation |
| backend-architecture-reference | Four screenshot-based diagrams covering backend layers, CQRS and event replay |

The [fixture index](../examples/fixture-index.json) lists the generated SVGs. Component examples have 360 px and 840 px light fixtures. Ordinary decks also include 840 px dark fixtures. The four screenshot-based decks have an 840 px light fixture for each slide and a separate [original PNG](../reference-assets/screenshots/) for visual comparison. The [component catalog](../components/CATALOG.md) lists component-level acceptance criteria.

Use `node scripts/author-context.mjs --template app-screen-patterns catalogue` to retrieve an editable presentation with just the catalogue slide. Use `layout-comparison` for the four wireframes, or omit the slide ID to retrieve both.
