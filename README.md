# SVG Presentation Studio

**Turn JSON into SVG diagrams, dashboards, and slides.** Edit a presentation in your browser and export it as SVG, PNG, or editable JSON. The browser studio needs no account, installation, or API key.

**[Try it in your browser](https://softsynk.github.io/svg-dynamic-json-ui-presenations/)** · [Download the offline editor](https://github.com/softsynk/svg-dynamic-json-ui-presenations/releases/latest/download/offline.html) · [Create a playable deck](#create-an-illustrated-presentation-from-a-brief) · [Render from JavaScript](#render-a-slide-from-code) · [Use in Claude Code](#using-with-claude)

The `main` branch includes the standalone `npm run present` exporter, the illustrated architecture example, and the Claude decision-question tool. The latest tagged download is [v1.1.0](https://github.com/SoftSynk/svg-dynamic-json-ui-presenations/releases/tag/v1.1.0).

## Try it

1. **Start with an example** below, or select **Import** to open a `.json` file.
2. **Change a label** in **Presentation JSON** and watch the preview update. On a phone, switch between **Source** and **Preview**.
3. **Export your work.** Choose **Export SVG** for a scalable graphic, **Export PNG** for an image, or **Export** in the source panel to save the editable JSON.

| Make a | Start with |
| --- | --- |
| System diagram | [Request flow](https://softsynk.github.io/svg-dynamic-json-ui-presenations/?example=architecture) |
| Dashboard | [Platform metrics](https://softsynk.github.io/svg-dynamic-json-ui-presenations/?example=dashboard) |
| Roadmap | [Engineering milestones](https://softsynk.github.io/svg-dynamic-json-ui-presenations/?example=roadmap) |

To work offline, download the HTML file above and open it in your browser. The studio renders presentations on your device.

### Presentation examples

[![SVG Presentation Studio showing an editable CQRS diagram with write and read paths](frontend/public/social-preview.png)](https://softsynk.github.io/svg-dynamic-json-ui-presenations/?example=backend-architecture-reference&slide=3)

<details>
<summary>Laravel application layers</summary>

[![Architecture diagram connecting frontend clients to six business containers, the shared Ship layer, Laravel, and PHP](.github/assets/example-laravel-architecture.png)](https://softsynk.github.io/svg-dynamic-json-ui-presenations/?example=backend-architecture-reference&slide=1)

</details>

<details>
<summary>Layout and visualization components</summary>

[![Component gallery showing stacks, rows, grids, sections, visual primitives, and examples of metrics, progress, tables, and charts](.github/assets/example-component-catalog.png)](https://softsynk.github.io/svg-dynamic-json-ui-presenations/?example=visual-reference&slide=1)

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

## Run the studio locally

Use Node.js 22.12 or newer to run the browser editor from source.

```sh
git clone https://github.com/softsynk/svg-dynamic-json-ui-presenations.git
cd svg-dynamic-json-ui-presenations
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open the address printed by Vite. To host the editor yourself, build it with `npm --prefix frontend run build` and serve `frontend/dist/`. [Deployment guide](deployment/README.md)

## Create an illustrated presentation from a brief

Give your coding agent the audience, the point you want to explain, and any visual reference. For example, “Follow PRESENTATION_AGENT.md. Create a three-slide walkthrough for a new engineer. Draw how a catalog change reaches the storefront, zoom in on the approval record, then show how to rebuild a public counter. Deliver playable HTML and editable JSON.” [Agent instructions](PRESENTATION_AGENT.md)

The agent authors the words and vector artwork. To turn its JSON into a self-contained presentation, run this from the checkout with Node.js 22.12 or newer. Try it with the included example first.

```sh
npm run present -- examples/json/illustrated-architecture.json walkthrough.html
```

Open `walkthrough.html` in a browser. Use Previous, Next or the arrow keys to present. On a phone, choose **Enlarge artwork** to inspect a fixed illustration. Press Escape or select **Exit presentation** for the reading view and editable JSON download. [Example source](examples/json/illustrated-architecture.json)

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
