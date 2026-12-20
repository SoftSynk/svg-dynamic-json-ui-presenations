# Create article visualizations with Visual Studio

Act as an editorial designer, data visualization specialist and frontend engineer. Read the article and implement publication-ready visuals directly in the article project. Preserve the author's claims, voice and the site's design system.

- Article or source file — [path, URL or pasted article]
- Target page or project — [path or current workspace]
- Audience and desired takeaway — [optional, infer from the article]
- Data sources and publishing constraints — [optional]

## Start with the reader

Inspect the article, its rendered page, content width, typography, themes and supported embed methods. Identify the passages where a reader needs to compare options, understand a relationship, follow a process, interpret evidence or explore a decision. For each proposed figure, name the question it answers, the takeaway and exactly where it belongs. Drop figures that repeat a sentence without making it easier to understand. Proceed through implementation and verification.

Use only supported claims and source data. Preserve units, time periods, denominators and uncertainty. Label assumptions and illustrative scenarios. If numbers are missing, use a qualitative diagram or identify the missing evidence. Never turn a qualitative claim into an invented chart.

## Use the existing library first

Locate the Visual Studio checkout and read its [authoring skill](../skills/visual-studio/SKILL.md). Consult the [agent interface guide](agent-interface.md) as needed. Browse the [local library](https://presentation.test/) for visual reference when available. The CLI works independently.

Run the following from the article project with Node 22.12 or later. Set `STUDIO` to the absolute path of your Studio checkout. Substitute search terms and IDs appropriate to the article.

```sh
STUDIO="/path/to/visual-presentation-system"
node "$STUDIO/scripts/visual.mjs" search comparison --mode json --kind component --limit 3
node "$STUDIO/scripts/visual.mjs" search calculator --mode html --kind component --limit 3
node "$STUDIO/scripts/visual.mjs" search --kind template --mode json --limit 3
node "$STUDIO/scripts/visual.mjs" search --kind template --mode html --limit 3
node "$STUDIO/scripts/visual.mjs" get json:comparison
node "$STUDIO/scripts/visual.mjs" get html:calculator
```

**Components are the building blocks. Templates are reference examples.** Inspect a relevant template for grouping, sequencing, hierarchy and interaction. Use `get ID` for a compact outline or `start ID -o reference.json` to study a full example locally. For instance, `json:comparison` is a reusable block and `json:template-comparison` is an entire presentation. HTML references include `html:composition`, `html:learning-guide` and `html:product-review`.

Compose a custom figure from the smallest suitable set of existing components. Replace all sample copy and data. Look up component fields before using them. Keep large examples and generated output in files. Leave the shared Studio library unchanged unless explicitly asked to extend it.

## Choose the format per figure

- **JSON → SVG** for a static chart, comparison, timeline, annotated interface, architecture diagram or process flow. Export a single figure at the article's content width. Check label readability on phones and produce a separately reflowed narrow SVG when necessary.
- **Interactive HTML** when the reader learns by changing an input, switching scenarios, inspecting data or exploring a simulation. Start with a meaningful default and make the effect of each control visible. Use a coordinated component when multiple views must respond together.
- Use both formats across the article when each serves a purpose. Keep each draft in its own format. Never mix the two component schemas in one tree.

For example, a pricing article might use a JSON comparison beside the description of two plans, then an HTML calculator beside the explanation of usage costs. Only use a calculator whose formula matches the article. State the assumptions and show the default result in plain text.

HTML drafts use `{"title":"…","blocks":[…]}` with `[type,data,title?]` or `[type,children,title?]`. JSON drafts add `"mode":"json"` and use `[type,props]` or `[type,children,props?]`. Use bare component types inside drafts. Give each child of a dashboard, tab group or switcher a meaningful title.

## Build and integrate

Keep an editable draft per figure in the article project. Choose descriptive filenames. The following examples assume you have created the corresponding drafts. Run only the commands needed for your figures.

```sh
node "$STUDIO/scripts/visual.mjs" check comparison.draft.json
node "$STUDIO/scripts/visual.mjs" build comparison.draft.json --format svg --slide 1 --width 840 -o comparison.svg
node "$STUDIO/scripts/visual.mjs" check calculator.draft.json
node "$STUDIO/scripts/visual.mjs" build calculator.draft.json -o calculator.html
node "$STUDIO/scripts/visual.mjs" build calculator.draft.json --format source -o calculator.editable.html
```

Use the site's existing figure or embed component. Place each visual beside the claim it explains. Match the article's rhythm, typography, spacing and colors. Give one idea visual priority. Use direct labels, purposeful emphasis and a concise caption that explains what the reader should notice. Avoid repeated headings, decorative panels, unnecessary controls and dashboard chrome.

Use accessible figure markup, useful alt text or a text summary, source attribution and a readable fallback for interactive content. For complex charts, make the underlying values available in accessible text or a table. Use a titled responsive iframe for a standalone player where supported. Use `--format inline` only when the publishing platform supports the generated fragment and scripts. Respect existing content policies. If embedding is blocked, provide a static figure plus a link to the interactive player. Remove any private data, including hidden rows, before export.

## Verify and deliver

Resolve validation errors and review warnings. Open the actual article with the visuals in place. Check at 360 px, the article's normal column width and a wide viewport. Verify supported themes, text legibility, clipping, layout shifts, keyboard access, focus, chart labels, calculations and boundary values. Confirm that a reader can understand the main point if scripts are unavailable. Compare every number and conclusion with the source. Fix issues and repeat the relevant checks.

Return the integrated page or local preview, editable drafts, exported assets and screenshots at phone and desktop widths. Summarize each figure's placement, takeaway, component IDs, template reference and verification. Flag missing data or anything you could not test. Keep changes local unless publication was explicitly requested.
