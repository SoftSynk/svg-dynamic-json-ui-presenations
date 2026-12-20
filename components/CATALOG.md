# Component catalog

Every component below has a JSON example and native SVG reference (desktop and mobile). Canonical exact property types, required fields, bounds and defaults are in `registry.json`. Containers require a `children` array, which may be empty. Each component fixture renders at 360 and 840 px. Responsive components reflow within the available width. Fixed diagrams and screen wireframes preserve their geometry and scale to fit.

## `stack`
Vertical composition. Vertical gap; empty stack zero height; children grow naturally.

**Children:** yes. **Props:** `gap`.
**Defaults:** `{"gap": "normal"}`.
**Reference:** [JSON](../examples/json/component-stack.json) · [840 SVG](../examples/svg/component-stack--s1--840--light.svg) · [360 SVG](../examples/svg/component-stack--s1--360--light.svg).

## `row`
Responsive equal-width horizontal composition. Equal responsive columns, wraps to one column; align applies vertically.

**Children:** yes. **Props:** `gap`, `align`.
**Defaults:** `{"gap": "normal", "align": "start"}`.
**Reference:** [JSON](../examples/json/component-row.json) · [840 SVG](../examples/svg/component-row--s1--840--light.svg) · [360 SVG](../examples/svg/component-row--s1--360--light.svg).

## `grid`
Responsive grid of related content. 2–4 requested columns, 220px minimum; rows top-aligned.

**Children:** yes. **Props:** `columns` (required), `gap`.
**Defaults:** `{"gap": "normal"}`.
**Reference:** [JSON](../examples/json/component-grid.json) · [840 SVG](../examples/svg/component-grid--s1--840--light.svg) · [360 SVG](../examples/svg/component-grid--s1--360--light.svg).

## `section`
Logical content section. Heading, optional muted description, children; use for logical grouping.

**Children:** yes. **Props:** `title` (required), `description`, `gap`.
**Defaults:** `{"gap": "normal"}`.
**Reference:** [JSON](../examples/json/component-section.json) · [840 SVG](../examples/svg/component-section--s1--840--light.svg) · [360 SVG](../examples/svg/component-section--s1--360--light.svg).

## `card`
Bounded concept or information panel. Icon/title/description, 16px padding and thin border; children inside panel; avoid excessive nesting.

**Children:** yes. **Props:** `title` (required), `description`, `icon`, `tone`, `align`.
**Defaults:** `{"tone": "neutral", "align": "start"}`.
**Reference:** [JSON](../examples/json/component-card.json) · [840 SVG](../examples/svg/component-card--s1--840--light.svg) · [360 SVG](../examples/svg/component-card--s1--360--light.svg).

## `text`
Plain text with semantic hierarchy. Plain escaped text; wraps, heading/title 20/26, body 15, caption 13.

**Children:** no. **Props:** `text` (required), `variant`, `align`, `tone`.
**Defaults:** `{"variant": "body", "align": "start", "tone": "neutral"}`.
**Reference:** [JSON](../examples/json/component-text.json) · [840 SVG](../examples/svg/component-text--s1--840--light.svg) · [360 SVG](../examples/svg/component-text--s1--360--light.svg).

## `icon`
Consistent line icon. Decorative outline glyph, 16/20/24/32px; use textual title nearby.

**Children:** no. **Props:** `name` (required), `size`, `tone`.
**Defaults:** `{"size": "lg", "tone": "neutral"}`.
**Reference:** [JSON](../examples/json/component-icon.json) · [840 SVG](../examples/svg/component-icon--s1--840--light.svg) · [360 SVG](../examples/svg/component-icon--s1--360--light.svg).

## `badge`
Small meaningful status. Small status pill; label wraps; semantic outline only.

**Children:** no. **Props:** `label` (required), `tone`.
**Defaults:** `{"tone": "neutral"}`.
**Reference:** [JSON](../examples/json/component-badge.json) · [840 SVG](../examples/svg/component-badge--s1--840--light.svg) · [360 SVG](../examples/svg/component-badge--s1--360--light.svg).

## `divider`
Subtle horizontal separator. 1px neutral horizontal rule.

**Children:** no. **Props:** none.
**Defaults:** `{}`.
**Reference:** [JSON](../examples/json/component-divider.json) · [840 SVG](../examples/svg/component-divider--s1--840--light.svg) · [360 SVG](../examples/svg/component-divider--s1--360--light.svg).

## `arrow`
Simple directional connection. 22px centered directional icon; not semantic graph.

**Children:** no. **Props:** `direction`.
**Defaults:** `{"direction": "down"}`.
**Reference:** [JSON](../examples/json/component-arrow.json) · [840 SVG](../examples/svg/component-arrow--s1--840--light.svg) · [360 SVG](../examples/svg/component-arrow--s1--360--light.svg).

## `metric`
Key numeric or textual measure. Muted label, 32px value, optional change; use for genuine values.

**Children:** no. **Props:** `label` (required), `value` (required), `change`, `tone`.
**Defaults:** `{"tone": "neutral"}`.
**Reference:** [JSON](../examples/json/component-metric.json) · [840 SVG](../examples/svg/component-metric--s1--840--light.svg) · [360 SVG](../examples/svg/component-metric--s1--360--light.svg).

## `progress`
Measurable completion. Labeled 0–100 percent bar, explicit value; never infer completion.

**Children:** no. **Props:** `label` (required), `value` (required), `tone`.
**Defaults:** `{"tone": "info"}`.
**Reference:** [JSON](../examples/json/component-progress.json) · [840 SVG](../examples/svg/component-progress--s1--840--light.svg) · [360 SVG](../examples/svg/component-progress--s1--360--light.svg).

## `table`
Structured comparison or data. Scalar/null cells, exact column count; mobile row panels retain headers.

**Children:** no. **Props:** `columns` (required), `rows` (required), `caption`.
**Defaults:** `{}`.
**Reference:** [JSON](../examples/json/component-table.json) · [840 SVG](../examples/svg/component-table--s1--840--light.svg) · [360 SVG](../examples/svg/component-table--s1--360--light.svg).

## `chart`
Bar, line, area and pie charts. Zero inclusive axes, legends, signed values; pie max 6 positive-total categories. Exact data in transcript.

**Children:** no. **Props:** `kind` (required), `series` (required), `data` (required), `title`, `unit`.
**Defaults:** `{}`.
**Reference:** [JSON](../examples/json/component-chart.json) · [840 SVG](../examples/svg/component-chart--s1--840--light.svg) · [360 SVG](../examples/svg/component-chart--s1--360--light.svg).

## `flow`
Directed acyclic system or process graph. Ranked acyclic graph, auto direction fallback, dense/labelled textual relationships; all endpoints valid.

**Children:** no. **Props:** `direction`, `nodes` (required), `edges` (required), `title`.
**Defaults:** `{"direction": "down"}`.
**Reference:** [JSON](../examples/json/component-flow.json) · [840 SVG](../examples/svg/component-flow--s1--840--light.svg) · [360 SVG](../examples/svg/component-flow--s1--360--light.svg).

## `timeline`
Ordered milestones. Ordered events, rail and dots; descriptive dates are strings, not parsed.

**Children:** no. **Props:** `items` (required).
**Defaults:** `{}`.
**Reference:** [JSON](../examples/json/component-timeline.json) · [840 SVG](../examples/svg/component-timeline--s1--840--light.svg) · [360 SVG](../examples/svg/component-timeline--s1--360--light.svg).

## `tree`
Hierarchical relationships or files. Parent references, preorder traversal, capped indent, no cycles.

**Children:** no. **Props:** `items` (required).
**Defaults:** `{}`.
**Reference:** [JSON](../examples/json/component-tree.json) · [840 SVG](../examples/svg/component-tree--s1--840--light.svg) · [360 SVG](../examples/svg/component-tree--s1--360--light.svg).

## `callout`
Important note or warning. Restrained surface/semantic border; short important note, not default summary box.

**Children:** no. **Props:** `title`, `text` (required), `tone`.
**Defaults:** `{"tone": "neutral"}`.
**Reference:** [JSON](../examples/json/component-callout.json) · [840 SVG](../examples/svg/component-callout--s1--840--light.svg) · [360 SVG](../examples/svg/component-callout--s1--360--light.svg).

## `list`
Use strings for simple lists or objects with a title and optional description for outcomes with supporting evidence. The optional tone colors the marker. Include the status in the text when its meaning matters. Both formats support numbering and wrap at the available width.

**Children:** no. **Props:** `items` (required), `ordered`.
**Defaults:** `{"ordered": false}`.
**Reference:** [JSON](../examples/json/component-list.json) · [840 SVG](../examples/svg/component-list--s1--840--light.svg) · [360 SVG](../examples/svg/component-list--s1--360--light.svg).

## `markdown`
Restricted Markdown headings, paragraphs, lists and inline markers as text. Restricted headings and bullets, rest literal; no HTML or rich link rendering.

**Children:** no. **Props:** `text` (required).
**Defaults:** `{}`.
**Reference:** [JSON](../examples/json/component-markdown.json) · [840 SVG](../examples/svg/component-markdown--s1--840--light.svg) · [360 SVG](../examples/svg/component-markdown--s1--360--light.svg).

## `code`
Inert source code, monospace and wrapped. Mono text, preserves indentation, wraps; no execution or SVG syntax highlighting.

**Children:** no. **Props:** `language`, `code` (required).
**Defaults:** `{"language": "text"}`.
**Reference:** [JSON](../examples/json/component-code.json) · [840 SVG](../examples/svg/component-code--s1--840--light.svg) · [360 SVG](../examples/svg/component-code--s1--360--light.svg).

## `hero`
Editorial title and subtitle with optional icon. Optional icon and eyebrow, 32px headline, concise description.

**Children:** no. **Props:** `eyebrow`, `title` (required), `description`, `icon`, `align`.
**Defaults:** `{"align": "start"}`.
**Reference:** [JSON](../examples/json/component-hero.json) · [840 SVG](../examples/svg/component-hero--s1--840--light.svg) · [360 SVG](../examples/svg/component-hero--s1--360--light.svg).

## `comparison`
Side-by-side concepts (automatically stacks on mobile). 2–4 concept cards with bullet points; stacks on mobile.

**Children:** no. **Props:** `items` (required).
**Defaults:** `{}`.
**Reference:** [JSON](../examples/json/component-comparison.json) · [840 SVG](../examples/svg/component-comparison--s1--840--light.svg) · [360 SVG](../examples/svg/component-comparison--s1--360--light.svg).

## `connector`
SVG branching connection between aligned nodes. 2–4 branches at 12px gap; mobile single indicator; use flow for relationship semantics.

**Children:** no. **Props:** `branches` (required).
**Defaults:** `{}`.
**Reference:** [JSON](../examples/json/component-connector.json) · [840 SVG](../examples/svg/component-connector--s1--840--light.svg) · [360 SVG](../examples/svg/component-connector--s1--360--light.svg).

## `app-screen`

App chrome with an optional brand, navigation, toolbar icons, breadcrumb, page heading and primary action. Place ordinary components in `children` for the detailed body. Narrow screens move navigation above the body. `activeNav` selects a zero-based navigation index. `caption` and `note` place a label below the screen.

Use `wireframe` with empty `children` to show just the layout. Choose `dashboard` for KPIs and trends, `workspace` for parallel work panes, `management` for searchable records, or `settings` for grouped preferences. A wireframe accepts `caption` and `note` as accompanying props. Compose several in a two-column `grid` for a responsive comparison.

[JSON](../examples/json/component-app-screen.json) · [840 SVG](../examples/svg/component-app-screen--s1--840--light.svg) · [360 SVG](../examples/svg/component-app-screen--s1--360--light.svg)

## `record-list`

Structured catalogue or inbox with required `rows` and optional search label, filter label, tabs, record count and pagination. Each row has a title and can include a description, status, status tone and registered icon. Use `rows: []` for the empty state and `activeTab` for the selected zero-based tab index. Search, filters, tabs and actions illustrate an interface state in the SVG. The transcript retains the labels and states.

[JSON](../examples/json/component-record-list.json) · [840 SVG](../examples/svg/component-record-list--s1--840--light.svg) · [360 SVG](../examples/svg/component-record-list--s1--360--light.svg)

## `diagram`

Use a diagram when artwork depends on exact coordinates. Its required `width`, `height` and `elements` define an authored viewport. As a child component it scales to its available width and clips at the viewport edges. With `fullBleed: true` at the slide root it supplies the visible slide. `background` and `description` are optional.

- `rect`, `line`, `circle`, `path` and `text` are editable records. Paths allow SVG drawing commands and bounded numeric arguments. Colors accept six-digit hex and `none`. Set `darkFill` or `darkStroke` to override dark-mode paint. Use a `strokeOpacity` between 0 and 1 for translucent edges.
- Text uses baseline coordinates. It supports weight, anchor, rotation, tracking and optional `textLength`. Choose `sans` for system type, `mono` for monospaced type or `inter` for the bundled Inter font. The studio embeds Inter when exporting slides that use it.
- Full-bleed diagrams can declare named `checks` with accessible labels and hit bounds in authored coordinates. A check defaults to checked. Elements can use `when: { check, checked }` to react to one check or `all`. SVG and PNG exports capture the selected state as artwork. The studios expose interactive check controls. Standalone HTML decks use the initial state. The text transcript follows the state used to render the slide.

[JSON example](../examples/json/component-diagram.json) · [840 px SVG](../examples/svg/component-diagram--s1--840--light.svg) · [360 px SVG](../examples/svg/component-diagram--s1--360--light.svg)
