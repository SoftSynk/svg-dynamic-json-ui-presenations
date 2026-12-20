# Author interactive visuals in Studio

Use **Interactive** for a live chart, simulation or product example. Use **Presentation** for slides authored in JSON and rendered as SVG. **Library** keeps complete reference **Templates** separate from reusable visual **Components**. Search either collection, or filter by format, category or companion availability. The [catalog](interactive-catalog.md) lists the examples and expected checks.

## Browse the Studio library

Open the [Studio library](https://presentation.test/) after [setting up Herd](../deployment/README.md#local-studio-with-herd). The library groups JSON and HTML into reusable **Components** and **Reference templates**. Choose a section in the sidebar or use **Library section** on narrow screens.

Use **Category** to narrow the results and **Search library** to match names, types and categories. Press `/` to focus search when no field or preview is active. **Grid view** emphasizes artwork. **List view** fits more names and categories on screen. Your search and layout stay in memory when you visit the editor. Switching sections clears the category.

The sidebar sets the address hash. `#json` and `#html` show one format. `#json-components`, `#json-templates`, `#html-components` and `#html-templates` show one group. No hash, or an unknown hash, shows all items.

Select a card or row to preview it without changing your draft. **Previous item** and **Next item** follow the filtered results. For a deck, use the separate slide controls to browse its pages.

- A component preview has **Copy block JSON**. It also has **Open example in editor** when the component has a standalone example.
- A **Reference templates** preview has **Open in editor**.

Choose **Close preview** or press Escape to return to the item you just viewed. **Open editor** starts in the current section's format, defaulting to JSON for **All items**. Once you have visited the editor, it resumes the last workspace. Select the Studio logo at the upper left to return to the library. Your in-memory drafts stay open.

Direct links still open the editor. Links with `?mode=json`, `?mode=html`, `?example=…` or `?slide=…` open it as before, for example `?mode=html&example=request-volume` or `?example=deck&slide=2`.

The home page differs from the editor's own **Library** and **Components** pickers, which switch items inside an open workspace. The standalone `playground/offline.html` is a single-file JSON editor that opens as its own file and does not use the home page.

## Open, edit and save

1. Open the [Request volume interactive example](https://presentation.test/?mode=html&example=request-volume) or the [second slide of the sample JSON deck](https://presentation.test/?example=deck&slide=2). Slide numbers in links start at one. With Vite or the review server, append the same query to the URL printed by the server.
2. In the editor, open its **Library** picker, find a template and choose **Use a copy**, or choose **Import** in Interactive. To start from a component instead, switch to **Components**, select one and choose **Open example in editor** when available. Edit its title or embedded JSON, then choose **Run preview**. Each template validates its own data. For a phone-width check, open **View** and set **Width** to **320 px** and inspect the labels, keyboard controls and summary. Use **Source** and **Preview** to move between panes on a phone.
3. Choose **Download** in the HTML source toolbar to save the editable draft. In a narrow pane, look for the download icon labeled **Download HTML source**. An unsupported or unvalidated draft downloads as text. A validation error gives a line and preserves the last successful preview. You can use **Restore draft**, **Recover unfinished edit** and **Reset example** in the active workspace. A `?mode=html` link resumes the saved HTML draft for that browser origin when local storage is available.
4. To transfer data, choose **Open HTML companion** from a paired JSON example. When fields are missing, Studio offers a separately labeled sample. In Request volume, choose a complete date window, then open **More exports** and choose **Create JSON snapshot**. The snapshot recomputes the total and chart from that window. Review the [transfer rules](interactive-catalog.md#companion-transfers) before replacing a destination draft.

## Choose an export

Use the preview export button for a standalone player. The **More exports** arrow beside it opens the inline export and, in Request volume, the full-data player and JSON snapshot. If the latest week is incomplete, you can still export the full dataset. Exporting a selection or creating a snapshot needs a complete reporting window.

| Format | Use it for | Included data |
| --- | --- | --- |
| **Download HTML source** | Reopen in the editor or revise by hand | The draft, including all embedded data |
| **Export selected** | Play the chosen Request volume window offline | The selected dates and request counts |
| **Export full-data player** | Let the recipient explore the complete data offline | All template data, with compatible current interaction state |
| **Export inline fragment** | Use the local inline v1 format or test a compatible external host | All template data and the reviewed program |

Check the date range and row count above the Request volume preview. **More exports** lists the date range, row count and fields for the full dataset. Choose **Export selected** to share only the chosen window. Before exporting another template, remove any fields or records you cannot share and validate a copy. Full-data players and inline fragments contain their data in the file even when it is hidden in the current view. A standalone player opens directly in a browser and renders its content in a sandboxed iframe. Keep the editable section as a separate file for revisions.

## Compose a custom template

For short agent-authored inputs, start with the [compact CLI and HTTP API](agent-interface.md). Both expand to the same validated block format described here.

Compose an interactive page from reusable blocks using JSON. The shipped chart, dashboard, simulation, and product components work alongside text, metrics, and layout blocks. The same runtime renders new compositions when you run the preview or export them.

In Studio:

1. Open **Library → Templates**, set **Format** to **HTML**, and use a copy of one of the three composition starters.
2. Choose **Components** in the Interactive editor. The library opens on HTML components, including primitives and layout blocks.
3. Select a component to preview it, then choose **Copy block JSON**. If the clipboard is unavailable, copy the selected text under **Block JSON**. Previewing and copying leave your draft unchanged.
4. Choose **Back to components** or press Escape to return to the list. Close the library, paste the block into `blocks` or `children`, and give it a unique ID.

A JSON component copies a presentation block instead. Use it as a slide's `root` or as a child of a presentation layout, with node IDs that are unique across the document. HTML and JSON blocks use different contracts and cannot be pasted into each other's documents.

Run these commands from the repository root after `npm --prefix frontend ci`.

```sh
node frontend/scripts/interactive.mjs components
node frontend/scripts/interactive.mjs component metric-trends
node frontend/scripts/interactive.mjs component grid
node frontend/scripts/interactive.mjs component dashboard
node frontend/scripts/interactive.mjs template composition > weekly-review.html
```

`components` prints a JSON inventory of types, titles, families, and descriptions. `component TYPE` prints a valid block with the component's data or children. Copy the blocks you need into a `blocks` array, assign unique IDs, and replace the sample values. The [catalog](interactive-catalog.md#compositions) links to three mixed starters. Use `template product-review` for an options comparison or `template learning-guide` for a guided exercise.

### Find a Visualize block

Open [HTML components](https://presentation.test/#html-components) and search for `Visualize`, a tag such as `dash-table`, or a function such as `Plot.box`. The [name map](interactive-catalog.md#visualize-111-names) links the installed release's dashboard controls, chart widgets and diagnostic widgets to Studio types. For a balance chart use `Plot.waterfall`. For a request timeline use `viz-waterfall`.

Choose **Copy block JSON** to reuse the block with Studio's offline renderer. Visualize names are search terms. The JSON uses Studio's types and fields and needs no plugin or hosted API.

For an editable layout, put titled children in a `dashboard`. Readers can move cards, rename them and resize them on a 12-column grid. Cards stack on narrow screens. Keep child IDs stable so the saved layout and selected tabs still match after reordering.

To summarize your own data in `filters` or `labeled-select`, replace the starter's `data` with one to eight text dimensions, a nonnegative numeric measure and matching rows.

```json
{
  "dimensions": [{"key": "team", "label": "Team"}],
  "measure": {"key": "bugs", "label": "Open bugs"},
  "rows": [{"team": "Search", "bugs": 5}, {"team": "Payments", "bugs": 2}]
}
```

- In `worklist`, set `rowKey` to the name of a column with unique, nonempty text or numeric IDs. This keeps the same record selected after sorting or reordering the data.
- In `date-range`, use `latest` and optionally `earliest` as ISO dates. Choose one to six unique day counts for `presets` and one of those counts for `defaultDays`.
- In `calendar`, set `now` to a timestamp with an offset for a time marker. Events accept `detail`, a `video` flag and a `tone` of blue, green, red, orange, purple or yellow. Request waterfall spans accept `service` and `status` (`ok`, `warning` or `error`). Flame chart frames accept `category`.

### Choose a chart

Use `trend` for daily observations, with unique `YYYY-MM-DD` dates and one value per date. Its moving averages use calendar-day windows. Use a `null` value to mark a missing observation and break the line. For evenly spaced reporting periods such as weeks or months, use `metric-trends` with a period label for each value. Use `ranked-bars` to compare categories such as regions, teams, or products, and `grouped-bars` to compare several measures per category.

For two series that can cross, choose `difference`. Set `series` to two names and use those names as the numeric fields in each dated row. The gap is the first value minus the second. A `null` breaks the corresponding line and leaves the gap unshaded.

### Write and export a composition

Save this example as `review.json`.

```json
{
  "title": "Release readiness",
  "blocks": [
    {
      "id": "milestones",
      "type": "grid",
      "children": [
        {
          "id": "checks",
          "type": "metric",
          "data": {"label": "Passed checks", "value": "18 of 20", "context": "Release candidate 2"}
        },
        {
          "id": "verified",
          "type": "progress",
          "data": {"label": "Verification complete", "value": 90}
        }
      ]
    },
    {
      "id": "estimate",
      "type": "calculator",
      "title": "Estimate the pilot cost",
      "data": {"price": 0.08, "volume": 4000}
    }
  ]
}
```

```sh
node frontend/scripts/interactive.mjs compose review.json review.html
node frontend/scripts/interactive.mjs check review.html
node frontend/scripts/interactive.mjs export review.html review.player.html
node frontend/scripts/interactive.mjs inline review.html review.inline.html
```

Omit the output path on `compose` to print the editable v1 section. `compose` and `check` print a warning on stderr when a full component has a field it does not use, such as `critcal` on a request-waterfall span. Each warning gives the path and the known fields. The document is still valid and stdout is unchanged. Fields you name yourself, such as span `attributes`, `data-explorer` records and rows keyed by `series`, are not checked. Import `review.html` in Studio and run the preview, or open `review.player.html` directly in a browser and exercise its controls. Check desktop and phone layouts. Keep the original JSON and editable section for later changes. Both the player and inline fragment include **all** composition data, including content inside collapsed disclosures, inactive alternatives, and filtered blocks. Blocks keep independent interaction state under their IDs. Running the preview after changing the source resets the previous view state.

### Compose from JavaScript

Import `compose` in Node or from frontend code that uses the project's bundler. It accepts plain JSON-compatible data, validates it, and returns the same editable section as the CLI.

```js
import { compose } from './frontend/interactive/authoring.mjs';

const source = compose({
  title: 'Pilot budget',
  blocks: [
    { id: 'estimate', type: 'calculator', data: { price: 0.08, volume: 4000 } }
  ]
});
```

### Composition data

- Use exactly `{title, blocks}` in the input JSON. The editable HTML stores the title in `h2` and `{blocks}` in the data script. The document title takes 1–160 characters.
- A leaf takes `{id, type, title?, data}`. A container takes `{id, type, title?, children}`. Each ID starts with a lowercase letter, then uses lowercase letters, digits or hyphens, up to 48 characters. IDs must be unique throughout the composition.
- A composition supports up to 48 blocks, five levels of nesting, and 12 complex blocks drawn from the original interactive examples. The component's own data limits still apply. Input JSON and editable HTML must fit within 1,000,000 UTF-8 bytes. Inline output must be smaller than 1,000,000 bytes. Use finite JSON numbers and omit `__proto__`, `prototype`, and `constructor` keys.
- Use `stack` for a vertical sequence, `grid` for responsive columns, `row` for wrapping inline items and `controls` for up to two columns of fields. Group related blocks in a `panel` or hide details in a titled `disclosure`. Containers take a nonempty array of blocks.
- Use `tab-group` to show one view at a time, `switcher` to support comparisons or `dashboard` for editable cards. Each direct child of these three containers requires a title.

| Common primitive type | Data |
| --- | --- |
| `heading`, `text` | `{text}`. A text block also accepts `size` (`normal` or `small`) and `tone` (`neutral`, `muted` or `error`). |
| `button` | `{label, value?, variant?, fullWidth?, icon?, message?}`. Toggles a local boolean. Choose `primary`, `secondary` or `ghost`. |
| `link` | `{label, target?}`. Use another block's ID to reveal it, or omit the target to jump to the top. External URLs are unsupported. |
| `icon` | `{name, label, showLabel?, tone?}`. Use a [built-in icon name](../frontend/interactive/composition/primitives.mjs). The accessible label is required even when hidden. |
| `tooltip` | `{label, text, placement?}`. Opens on hover, focus or tap. Prefer `top`, `bottom`, `left` or `right`. |
| `checkbox` | `{label, value, description?}` with a boolean value |
| `radio-group` | `{label, value, options}`. Each option has a label and optional description. The value must match one label. |
| `file-input` | `{label, accept?, multiple?, description?}`. Use extensions such as `[".csv"]`. Only the selection count is reported. Studio never reads, uploads or saves these files. |
| `callout` | `{text, tone?}`. Use `info`, `success`, or `warning` for the tone. |
| `metric` | `{label, value, context?}` |
| `list` | `{items}` with an array of strings |
| `table` | `{columns, rows, caption, compact?, align?, nowrap?}`. Use a boolean for `compact`. Supply one alignment (`left`, `center` or `right`) or one `nowrap` boolean per column in the respective arrays. |
| `progress` | `{label, value}` with a percentage from 0 to 100 |
| `divider` | `{}` |

Use `components` for the full inventory, including input, choice, and layout blocks, and `component TYPE` for a valid starter for each type. Validate changes with `check` and review the result in Studio's **Run preview**.

**Contributors.** Build every new HTML example from reusable components. Under `frontend/interactive/`, register a full component in `registry.json`, supply sample data and validation in the family’s `samples.mjs`, and add its `mount` to the family’s `index.mjs`. For a primitive, add its sample data and validator to `composition/primitives.mjs` and its renderer to `composition/primitive-view.mjs`. Verify the component before combining it with other blocks in `composition/examples.mjs`, where mixed templates demonstrate example arrangements. [Composition contract tests](../testing/interactive/composition.test.mjs)

Generic fields keep their state within their own block. Wiring a field to another block or adding new behavior requires reviewed component code.

## Open and export single-component examples from the command line

Run these commands at the repository root after installing the locked frontend dependencies.

```sh
node frontend/scripts/interactive.mjs list
node frontend/scripts/interactive.mjs template request-volume > request-volume.html
node frontend/scripts/interactive.mjs check request-volume.html
node frontend/scripts/interactive.mjs export request-volume.html selected-player.html
node frontend/scripts/interactive.mjs export request-volume.html full-player.html --all --days=30
node frontend/scripts/interactive.mjs inline request-volume.html request-volume.inline.html
```

Request volume defaults to a seven-day selected window. Its `--days=7` or `--days=30` option selects the initial range. Exports use a temporary file and an atomic rename, reject output paths that alias the input, and report invalid data with a nonzero exit status. Keep using `npm run present -- input.json output.html` for JSON deck playback. The [Claude Code workflow](../claude-code/README.md) uses the existing JSON path.

## Local compatibility

| Input or environment | Local support | Verification or fallback |
| --- | --- | --- |
| **Editable section v1** | One complete `section` with `id="viz-ID"`, registered `data-template="ID"` and `data-version="1"`. Inside it, use a plain `h2` title of 1–160 characters and one `script type="application/json"` containing a template-specific data object. | Generate the starter with `template ID`. Use `check` or **Run preview** after editing. |
| **Request volume inline v1** | The editable section plus one literal native program and its controls and output. Import matches the exact program suffix and validates the embedded data. | [Known-good fixture](../testing/fixtures/interactive/request-volume.inline.html). On the sample, switch between 12,240 and 43,140 requests. |
| **Other generated inline v1 fragments** | The editable section plus a version marker, a style template and the reviewed local runner wrapped for the fragment root. Studio regenerates the expected fragment from its current build, in the current wrapper and the one immediately before it (without the inline title and color-scheme styles), and requires exact byte equality with either before using its data. | Reopen a same-build export and compare the recovered title and data. The earlier wrapper is accepted only when its runner and base styles match the current build. For any other build, recover the original editable section in the originating build or copy compatible data into a new starter. |
| **Unknown profile, edited program, remote import or full playback document** | These inputs fall outside the editable profile. In-budget unsupported imports remain recoverable as text. | [Unsupported script fixture](../testing/fixtures/interactive/unknown-script.html.txt). Preserve the original, then move compatible fields into a starter and validate it. Open full playback as a file. |
| **Offline and production-style local preview** | Exported players run on file URLs. The Studio runs from static files with Herd or on loopback. The existing `playground/offline.html` is the single-file JSON editor. | Use a local setup below. The browser tests cover the `/studio/` subpath and offline playback in Chromium, Firefox and WebKit. |
| **Visualize, Pages, Dashboard Pages and MCP Apps** | Local inline, state and dashboard interactions provide implementation and test fixtures. | Live account compatibility, permissions, sharing, source refresh and deployed behavior are unverified. Use a file or plain-text summary when a client lacks the required embedding support. |

Use strict UTF-8. The source limit is **1,000,000 bytes** and generated inline output must be smaller than that limit. Theme, selection and other view state live outside the source. A saved view must use fewer than **16,384 UTF-8 bytes** when serialized as JSON. An oversized view reopens at the defaults and leaves the draft intact. Source HTML is parsed as inert text. Custom behavior is a code contribution to a reviewed frontend module, with a registered template, validated sample and contract tests.

### Prepare an inline fragment for host review

Generate the fragment with the CLI and keep one unique root per rendered document. Preserve its root ID, embedded data and program bytes. Prefer 736 px for regular use, 1,024 px for a wide host surface, and verify 320 px reflow before sharing. Check the target host’s version, allowed assets, size bounds, rendering readiness requirements and support for the fragment’s classic script and styles. This profile bundles its dependencies and has no host-specific Plot readiness marker. If the host requires one or blocks a capability, record that in the compatibility result.

The generated inline adapter feature-detects `widgetState`, `setWidgetState` and updates via `openai:set_globals`. Compatible updates restore selection without echoing a save. State sends a complete private snapshot. Request volume exposes range and total as model-visible values, and the decision template exposes the chosen option. A save failure leaves the preview usable. Evaluate the disclosed values before sharing. A supported follow-up bridge is used only through an explicit user action. With an unavailable or denied bridge, use the copyable question and submit it manually if appropriate.

For an external evaluation, the planning baseline distinguishes curated Visualize 1.1.1 from bundled 1.1.0. The plan records chart asset references 1.13.7 and 1.10.3 in different materials and a 2 MiB dashboard preview reference. Verify the actual versions and limits of the permitted target before deciding whether a migration is needed. Keep an independent supported input and a negative case, and record restore, update and reopen behavior. Evaluate inline Page blocks and Dashboard Pages as separate surfaces, with explicit source permission, refresh, scoped filters, annotations, save/reopen and shared-snapshot checks. MCP Apps would require a separate tool and UI resource with its own consent and host verification.

## Serve the built Studio

Follow the [Herd setup](../deployment/README.md#local-studio-with-herd) to serve the build directly at the [local Studio library](https://presentation.test/). Rebuild after source changes. For Vite or the loopback production review at `/studio/`, see [local alternatives](../deployment/README.md#local-alternatives).

Deploy the build together under a path with a trailing slash, such as `/studio/`. The shell resolves only registered runner paths relative to that path. A preview frame has `sandbox="allow-scripts"` and an opaque origin. A fresh message port carries validated source data, bounded view state, readiness, height and errors. Each runner embeds exact script and CSS hashes and uses a deny-by-default resource policy with embedded assets. Publish the shell with `frame-src 'self'` and `frame-ancestors 'none'`. Serve only the registered runner documents with the response header `Content-Security-Policy: frame-ancestors 'self'` so Studio can embed them. The runner’s own policy is in its document. Static host support for response headers varies.

Revalidate entry HTML and stable runner filenames using `no-cache` with an ETag or Last-Modified. Serve content-hashed assets with a one-year immutable cache. Publish assets first and keep a complete previous build available with its source so you can restore both runner and shell together. [Deployment guide](../deployment/README.md)

## Verify a change locally

From the repository root, regenerate the catalog with `node frontend/scripts/catalog.mjs`, then check it with `node frontend/scripts/catalog.mjs --check`. After installing the frontend and testing dependencies and Playwright browsers, run `npm run check:studio`. Test that build with `npm --prefix testing test -- --project=chromium --project=firefox --project=webkit browser/library-home.spec.mjs browser/interactive.spec.mjs`. Playwright uses the loopback review server at `/studio/`. Record the browser and host used for every compatibility result. [Test setup](../testing/README.md)
