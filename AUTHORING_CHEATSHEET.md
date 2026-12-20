# Authoring cheat sheet

Compact working summary for writing presentation JSON without reading the schema, registry or contract. The schema (`schemas/presentation.schema.json`), registry (`components/registry.json`) and contract (`specifications/JSON_CONTRACT.md`) stay authoritative, and `claude-code/testing/cheatsheet.test.mjs` checks this sheet against them. Unknown fields are rejected, so use only what is listed here.

For Interactive HTML from a repository checkout, use the [composition guide](docs/interactive-studio.md#compose-a-custom-template). Session Visuals accepts presentation JSON.

## Pick the shape first

In a checkout, write the JSON described below. Run `npm run present -- input.json output.html` from the repository root for an offline presentation with an editable source download. The Session Visuals plugin also provides these tools.

- One decision with options: `show_question`.
- Status with evidence: `show_progress`.
- Anything else (a before and after, a comparison, a dependency picture, a small dashboard): `show_presentation` with the document below. Pass it as `presentationJson` (a JSON string) or as `presentationPath` (a `.json` file in the project).
- For application mockups or layout sketches, use the [app screen patterns](#app-screens).
- For a familiar report, adapt a pattern below. For an illustrated brief, compose the artwork from the subject and its relationships. Validation errors name the path (`$/slides/0/root/children/1/props/...`).

## Document

```
{"version":"1.0","title":"≤200 chars","theme":"light|dark","tokens":{...},"data":{...},"slides":[{"id","title","subtitle","aspect","root"}]}
```

- `version` is exactly `"1.0"`. `title` is required. `theme` defaults to `light`. Set `"theme":"dark"` for a dark default in exported presentations. The Studio preview can override the document theme.
- `tokens` (optional): any of `canvas surface border text muted success warning danger info`, each `#RRGGBB`. Skip it unless asked.
- `slides`: 1 to 20. Slide `id` is required (letters first, then letters, digits, `_` or `-`, up to 64) and unique. `title` and `subtitle` are optional header text. `aspect` is `auto|16:9|4:3|1:1` (default `auto`, a minimum height, never a crop). `root` is one node.
- Each node requires `id`, `type` and `props`. Containers also require a `children` array, which can be empty. Node ids are unique across the whole document and use the same id rule.
- `bind` (optional, rarely needed): `{"propName":"/json/pointer"}` copies a value from `data` into a prop that is already allowed. The raw props must still hold a valid fallback. `~` is `~0` and `/` is `~1` in a pointer.

## Components

Containers take `children` (0 to 50). Leaves take none. Strings have length caps (shown where short); keep them brief. Tones are `neutral|success|warning|danger|info`. Gaps are `compact|normal|loose`.

| type | required props | optional props |
|---|---|---|
| `stack` (container) | none | `gap` |
| `row` (container) | none | `gap`, `align` start/center/end |
| `grid` (container) | `columns` 2 to 4 | `gap` |
| `section` (container) | `title` ≤120 | `description` ≤500, `gap` |
| `card` (container) | `title` ≤120 | `description` ≤500, `icon`, `tone`, `align` |
| `text` | `text` ≤2500 | `variant` body/heading/caption/title, `align`, `tone` |
| `icon` | `name` (icon list) | `size` sm/md/lg/xl, `tone` |
| `badge` | `label` ≤120 | `tone` |
| `divider` | none | none |
| `arrow` | none | `direction` up/down/left/right |
| `metric` | `label`, `value` (string or number) | `change` ≤120, `tone` |
| `progress` | `label`, `value` 0 to 100 | `tone` |
| `table` | `columns`, `rows` | `caption` ≤500 |
| `chart` | `kind`, `series`, `data` | `title`, `unit` ≤20 |
| `flow` | `nodes`, `edges` | `direction` down/right, `title` |
| `timeline` | `items` | none |
| `tree` | `items` | none |
| `callout` | `text` ≤2500 | `title` ≤120, `tone` |
| `list` | `items` | `ordered` boolean |
| `markdown` | `text` ≤2500 | none |
| `code` | `code` ≤4000 | `language` ≤30 |
| `hero` | `title` ≤200 | `eyebrow` ≤80, `description` ≤600, `icon`, `align` |
| `comparison` | `items` (2 to 4) | none |
| `connector` | `branches` 2 to 4 | none |
| `app-screen` (container) | none | `wireframe`, `caption` ≤120, `note` ≤300, `brand` ≤80, `navigationLabel` ≤60, `navigation`, `activeNav`, `tools`, `breadcrumb` ≤160, `title` ≤120, `description` ≤300, `action` ≤60 |
| `record-list` | `rows` | `search` ≤80, `filter` ≤60, `tabs`, `activeTab`, `summary` ≤100, `pagination` ≤100, `empty` ≤200, `rowChevron` boolean |
| `diagram` | `width` ≤2048, `height` ≤4096, `elements` | `background`, `fullBleed`, `checks`, `description` ≤1500 |

Icons: `monitor database settings workflow layers server cloud shield check warning code folder file user users chart clock target zap globe lock mail search box arrow-down arrow-up arrow-left arrow-right git-branch cpu book calendar link list circle sparkles refresh credit-card package info`.

### Array item shapes

- `table`: `columns` 1 to 8 strings; `rows` up to 40, each an array of exactly as many cells as columns; a cell is a string, number, boolean or null.
- `chart`: `kind` is `bar|line|area|pie`. `series` is 1 to 6 of `{key,label}` with unique keys. `data` is 1 to 100 of `{label,values:{<key>:number}}`; every series key must appear in every `values`. Pie: one series, 1 to 6 non-negative values, positive sum.
- `flow`: `nodes` 1 to 30 of `{id,title,description?,icon?,tone?}`; `edges` up to 60 of `{source,target,label?}`. Endpoints must exist, no duplicate pair, no cycles.
- `timeline`: `items` 1 to 30 of `{title,description?,time?,tone?}`.
- `tree`: `items` 1 to 80 of `{id,parent,label,icon?}`; `parent` is another item's id or `null`; no cycles.
- `list`: `items` 1 to 40; each is a string or `{title,description?,tone?}`.
- `comparison`: `items` 2 to 4 of `{title,description?,icon?,points:[strings, up to 10],tone?}`. `points` is required; use `[]` for none.
- `app-screen`: `navigation` holds 1 to 10 labels of at most 80 characters. `activeNav` is a zero-based index into `navigation`. `tools` holds 1 to 3 registered icon names.
- `record-list`: `rows` holds 0 to 20 of `{title,description?,status?,tone?,icon?}`. Title is capped at 120 characters, description at 300, status at 80. `tabs` holds 1 to 6 labels of at most 80 characters. `activeTab` is a zero-based index into `tabs`. `empty` defaults to “No records”.

### App screens

Use `app-screen` for application chrome and compose its content for the task.

| Task | Layout | Detailed content |
|---|---|---|
| See metrics and trends at a glance | `dashboard` | `grid`, `metric`, `chart` |
| Work across linked panes, such as inbox and detail | `workspace` | `row` with labeled `section` children |
| Find, review, or list records | `management` | `record-list` with search, tabs and explicit statuses |
| Change preferences or account options | `settings` | `section` and `card` with setting labels and states |

For a wireframe, set `props.wireframe` to the layout name with `children: []`. Only `caption` and `note` may accompany `wireframe`. Put multiple wireframes in a two-column `grid` for comparison. App screen controls represent the chosen state in SVG. Use `diagram` when a design requires exact geometry.

Copy the editable catalogue example with `node scripts/author-context.mjs --template app-screen-patterns catalogue`. Use `layout-comparison` for the four wireframes. Both slides are in `examples/json/app-screen-patterns.json` in a checkout and in the plugin's bundled sources.

### Diagram primitives

Use `diagram` only when the picture needs exact coordinates. Colours are `#RRGGBB` or `none`. Up to 240 elements.

- `rect`: `x y width height` (optional `radius fill stroke strokeWidth dash darkFill darkStroke strokeOpacity`).
- `line`: `x1 y1 x2 y2 stroke` (optional `strokeWidth dash darkStroke strokeOpacity`).
- `circle`: `cx cy r` (optional `fill stroke strokeWidth dash strokeOpacity darkFill darkStroke`).
- `path`: `d` (SVG commands `MmLlHhVvCcSsQqTtAaZz`, ≤2400 chars; optional `fill stroke strokeWidth dash fillRule strokeOpacity darkFill darkStroke`).
- `text`: `x y text size` (y is the baseline; optional `fill weight anchor start/middle/end rotate font sans/mono/inter letterSpacing textLength darkFill`).
- Optional `checks` (up to 12, full-bleed only) are `{id,label,x,y,width,height,checked?}`; an element reacts with `when:{check,checked}`.
- Give shapes explicit `darkFill` and `darkStroke` when a dark theme matters.

### Illustrated presentations

Read the brief for the relationship the audience should see. In a database walkthrough this might be a publishing desk feeding a shared store. In a repair workshop it might be a magnified detail of a torn page. Draw those objects with editable paths, lines and shapes. Put labels in text elements and describe the relationship in `diagram.props.description` for the transcript.

Choose the composition per slide. A sequence can run left to right, a boundary can divide the page, and a close-up can explain a detail. Carry type, margins and accent colour through the deck. For a reference-led composition use a root diagram with `fullBleed: true`, give it an authored width and height, and draw its visible heading. For phone-first reading, put the figure inside a stack with ordinary text and captions so the copy reflows. The presentation player supplies slide count and navigation.

For a worked example, open `examples/json/illustrated-architecture.json` in the bundled sources. Its three slides use different drawings for a single brief. Use the requested topic, evidence and slide count when authoring a new deck.

## Limits

Document ≤256 KiB and ≤60,000 characters of text. Up to 200 nodes, depth 10. Container children ≤50. Slides 1 to 20. Numeric render width is 320 to 1440 px. Original width uses the full-bleed root diagram's authored width, up to 2048 px. Rendered height ≤24,000 px. Raw keys `__proto__`, `constructor` and `prototype` are rejected anywhere.

## Writing rules

- The slide title is the conclusion or the question. Put evidence nearby and the next action where the reader needs it. One takeaway per slide.
- Use status words (done, unverified, blocked, recommended) as well as colour, never colour alone. Label made-up numbers as illustrative.
- Sentence case. Plain words. Match the form to the content: a table for exact comparison, a flow for dependencies, a list for outcomes.
- In Session Visuals, end a free-form deck reply with the returned link. A host widget tool can also display inline fragments from `show_question` and `show_progress`.

## Patterns

Status update (what changed, what needs attention):

```json
{"version":"1.0","title":"Import feature status","slides":[{"id":"status","title":"The import works; large files still need a check","subtitle":"Status update","root":{"id":"body","type":"stack","props":{"gap":"normal"},"children":[{"id":"numbers","type":"grid","props":{"columns":3},"children":[{"id":"m1","type":"metric","props":{"label":"Checks passed","value":"24 of 26","tone":"success"}},{"id":"m2","type":"metric","props":{"label":"Needs attention","value":2,"tone":"warning"}},{"id":"m3","type":"metric","props":{"label":"Blocked","value":0}}]},{"id":"items","type":"list","props":{"items":[{"title":"Done: small file import","description":"Evidence: 20 sample files imported without errors.","tone":"success"},{"title":"Unverified: files over 50 MB","description":"Not run yet; memory use is unknown.","tone":"warning"}]}},{"id":"next","type":"callout","props":{"title":"Next action","text":"Run the large-file import and record peak memory.","tone":"info"}}]}}]}
```

Decision question (prefer `show_question`; this is the same shape by hand):

```json
{"version":"1.0","title":"Decision","slides":[{"id":"question","title":"Which sort order should the task list open with?","subtitle":"Question 1 of 4","root":{"id":"decision","type":"stack","props":{"gap":"normal"},"children":[{"id":"context","type":"text","props":{"text":"Teams scroll past finished work to find what is due next."}},{"id":"options","type":"comparison","props":{"items":[{"title":"Recommended · Due date first","description":"Shows what needs attention next.","points":[],"tone":"success"},{"title":"Alternative · Keep newest first","description":"No change; finished work stays in the way.","points":[],"tone":"neutral"}]}},{"id":"why","type":"callout","props":{"title":"Why recommended","text":"It answers what people ask when they open the list.","tone":"success"}}]}}]}
```

Before and after:

```json
{"version":"1.0","title":"Before and after","slides":[{"id":"change","title":"Search now answers in one step instead of three","root":{"id":"pair","type":"grid","props":{"columns":2},"children":[{"id":"before","type":"card","props":{"title":"Before","tone":"warning"},"children":[{"id":"b1","type":"list","props":{"ordered":true,"items":["Open the filter menu","Pick a field","Type the term"]}}]},{"id":"after","type":"card","props":{"title":"After","tone":"success"},"children":[{"id":"a1","type":"list","props":{"ordered":true,"items":["Type the term"]}}]}]}}]}
```

App management screen:

```json
{"version":"1.0","title":"App catalogue","slides":[{"id":"catalogue","root":{"id":"shell","type":"app-screen","props":{"brand":"Example Studio","navigation":["Home","Catalogue"],"activeNav":1,"title":"Apps","action":"New app"},"children":[{"id":"records","type":"record-list","props":{"rows":[{"title":"Atlas Journal","description":"Android · Windows","status":"Listed","tone":"success","icon":"box"}],"search":"Search apps","tabs":["All apps","Listed"],"activeTab":0}}]}}]}
```
