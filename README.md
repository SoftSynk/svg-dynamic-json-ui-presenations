# SVG Presentation Studio

**Turn JSON into SVG diagrams, dashboards, and slides.** Edit a presentation in your browser and export it as SVG, PNG, or editable JSON. The browser Studio needs no account or API key.

**[Open the local Studio library](https://presentation.test/)** · [Set up with Herd](deployment/README.md#local-studio-with-herd)

**For AI agents** · [Portable skill](skills/visual-studio/SKILL.md) · [CLI and local HTTP API](docs/agent-interface.md) · [Interactive report](skills/visual-studio/examples/dashboard.json) · [Two-slide deck](skills/visual-studio/examples/deck.json)

[Public GitHub Pages demo](https://softsynk.github.io/svg-dynamic-json-ui-presenations/) · [Download the offline editor](https://github.com/softsynk/svg-dynamic-json-ui-presenations/releases/latest/download/offline.html) · [Create a playable deck](#create-an-illustrated-presentation-from-a-brief) · [Render from JavaScript](#render-a-slide-from-code) · [Use in Claude Code](#using-with-claude)

## Build with an agent

With Node 22.12+ in this checkout, use one command for HTML reports and native SVG presentations. The interactive renderer needs the locked frontend dependencies.

```sh
npm --prefix frontend ci
node scripts/visual.mjs search waterfall --limit 3
node scripts/visual.mjs build skills/visual-studio/examples/dashboard.json -o review.html
node scripts/visual.mjs serve
```

The last command starts a foreground service at [127.0.0.1:4780/v1](http://127.0.0.1:4780/v1) with an [OpenAPI description](http://127.0.0.1:4780/v1/openapi.json). The CLI also works on its own. Use `get` for one component, `start` to save a complete sample and `check` for a short validation result.

## Try it

1. **Start with an example** from the **Studio library** home page or the links below. Use **Import** to open a `.json` file.
2. **Change a label** in **Presentation JSON** and watch the preview update. Set the preview width and theme under **View**. On a phone, switch between **Source** and **Preview**.
3. **Export your work.** Choose **Export SVG** for a scalable graphic or open the **More exports** arrow for PNG. Use **Export** in the source panel to save editable JSON.

| Make a | Start with |
| --- | --- |
| Illustrated walkthrough | [Three-slide architecture tour](https://presentation.test/?example=illustrated-architecture) |
| System diagram | [Request flow](https://presentation.test/?example=architecture) |
| Dashboard | [Platform metrics](https://presentation.test/?example=dashboard) |
| Roadmap | [Engineering milestones](https://presentation.test/?example=roadmap) |
| App mockup or wireframe | [App screen patterns](examples/json/app-screen-patterns.json) |

To work offline, download the HTML file above and open it in your browser. The studio renders presentations on your device.

For live charts, simulations and product examples, see the [Interactive Studio guide](docs/interactive-studio.md).

### Presentation examples

[![SVG Presentation Studio showing an editable CQRS diagram with write and read paths](frontend/public/social-preview.png)](https://presentation.test/?example=backend-architecture-reference&slide=3)

<details>
<summary>Laravel application layers</summary>

[![Architecture diagram connecting frontend clients to six business containers, the shared Ship layer, Laravel, and PHP](.github/assets/example-laravel-architecture.png)](https://presentation.test/?example=backend-architecture-reference&slide=1)

</details>

<details>
<summary>Layout and visualization components</summary>

[![Component gallery showing stacks, rows, grids, sections, visual primitives, and examples of metrics, progress, tables, and charts](.github/assets/example-component-catalog.png)](https://presentation.test/?example=visual-reference&slide=1)

</details>

## Render a slide from code

Use the standalone JavaScript renderer to generate SVG in a script or app. This example validates a bundled presentation and writes its first slide to `slide.svg`. Run it from the repository root with Node.js 22.12 or newer. The renderer has no package dependencies.

```sh
node --input-type=module <<'JS'
import { readFile, writeFile } from 'node:fs/promises';
import { renderJSON } from './rendering-engine/index.mjs';

const source = await readFile('examples/json/architecture.json', 'utf8');
const { svg } = renderJSON(source, { width: 840 });
await writeFile('slide.svg', svg);
JS
```

Pass `slideIndex` to render another slide, counting from zero. [Example JSON](examples/json/) · [Component catalog](components/CATALOG.md) · [JSON contract](specifications/JSON_CONTRACT.md) · [JSON Schema](schemas/presentation.schema.json)

## Run the Studio locally

With Herd and Node.js 22.12 or newer, clone, build and link the Studio.

```sh
git clone https://github.com/softsynk/svg-dynamic-json-ui-presenations.git
cd svg-dynamic-json-ui-presenations
npm --prefix frontend ci
npm --prefix frontend run build
(cd frontend/dist && herd link presentation --secure)
```

Open the [Studio library](https://presentation.test/) to browse JSON and HTML components and reference templates. Herd serves the build directly from `frontend/dist/`. Rebuild after source changes. Without Herd, use [Vite or the loopback review server](deployment/README.md#local-alternatives). [Library guide](docs/interactive-studio.md#browse-the-studio-library)

## Compose interactive HTML

Use reusable chart, simulation, data, and layout blocks to build custom interactive pages from JSON. Run these commands from the repository root after installing the frontend dependencies.

```sh
node frontend/scripts/interactive.mjs components
node frontend/scripts/interactive.mjs component metric-trends
node frontend/scripts/interactive.mjs template composition > weekly-review.html
```

Use `compose input.json output.html` to turn an original arrangement into editable HTML. Import it in Studio or use `export output.html player.html` to create an offline player. The guide includes a working composition and shows how to inspect its data and export it. [Interactive authoring guide](docs/interactive-studio.md#compose-a-custom-template)

## Create an illustrated presentation from a brief

Give your coding agent the audience, the point you want to explain, and any visual reference. For example, “Follow PRESENTATION_AGENT.md. Create a three-slide walkthrough for a new engineer. Draw how a catalog change reaches the storefront, zoom in on the approval record, then show how to rebuild a public counter. Deliver playable HTML and editable JSON.” [Agent instructions](PRESENTATION_AGENT.md)

The agent authors the words and vector artwork. To turn its JSON into a self-contained presentation, run this from the checkout with Node.js 22.12 or newer. Try it with the included example first.

```sh
npm run present -- examples/json/illustrated-architecture.json walkthrough.html
```

Open `walkthrough.html` in a browser. Use Previous, Next or the arrow keys to present. On a phone, choose **Enlarge artwork** to inspect a fixed illustration. Press Escape or select **Exit presentation** for the reading view and editable JSON download. [Example source](examples/json/illustrated-architecture.json)

## Create app screens from JSON

Use `app-screen` for navigation and page chrome, and `record-list` for catalogue or management mockups with search, tabs and statuses. The controls depict UI states in the SVG.

```sh
node scripts/author-context.mjs --template app-screen-patterns catalogue > app-screen.json
npm run present -- app-screen.json app-screen.html
```

Replace the final CLI argument `catalogue` with `layout-comparison` to get the four-layout comparison. Omit that argument to get both slides in one JSON file. When combining slides from different templates, copy their entries into one `slides` array. Give each slide a unique ID and each node a unique ID across the deck.

Run `node scripts/author-context.mjs app-screen record-list` for exact props and defaults. [Authoring cheat sheet](AUTHORING_CHEATSHEET.md)

## Contribute

Report a rendering problem with a small JSON example and the slide, width, and theme that reproduce it. Run `npm run check` before submitting changes. [GitHub issues](https://github.com/SoftSynk/svg-dynamic-json-ui-presenations/issues) · [Contributing guide](CONTRIBUTING.md) · [Architecture](architecture/ARCHITECTURE.md) · [Design system](design-system/DESIGN.md)

## Using with Claude

**Session Visuals** shows decision questions, coding progress and presentation previews directly in local Claude Code Desktop chats.

1. Install the plugin for this workspace from the repository root. Use Claude Code **2.1.330+** and Node.js **22.12+**.

   ```sh
   npm --prefix claude-code run prepare:plugin
   claude plugin marketplace add "$PWD/claude-code" --scope local
   claude plugin install session-visuals@visual-presentation-local --scope local --config "nodePath=$(command -v node)"
   ```

2. Open the clone in Claude Desktop’s **Code** tab and start a **Local** session. Run `/reload-plugins` if you’re using an existing session.
3. Run `/presentation-demo` to see a sample card without a model call. **Open presentation** opens the reading view. For a multi-slide deck, choose **Present** to play it.

| Command | What it does |
| --- | --- |
| `/session-visuals:question` | Ask one decision as a card with a recommended option, alternatives and an optional sketch. |
| `/session-visuals:progress` | Summarize the outcome, evidence, and next action from this coding session. |
| `/session-visuals:present <brief>` | Generate a presentation from a brief. |
| `/presentation-open examples/json/deck.json` | Open a saved deck without a model call. |

The renderer saves previews and editable JSON in `.claude/presentations/`. [Setup and troubleshooting](claude-code/README.md) · [Question skill](claude-code/plugin/skills/question/SKILL.md) · [Progress skill](claude-code/plugin/skills/progress/SKILL.md) · [Presentation skill](claude-code/plugin/skills/present/SKILL.md)

<details>
<summary>See a presentation preview</summary>

![Example presentation comparing two ratings and reviews layouts and recommending the summary-first option](claude-code/assets/presentation-example.png)

</details>
