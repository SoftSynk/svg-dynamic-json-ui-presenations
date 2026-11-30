# SVG Presentation Studio

Turn presentation JSON into architecture diagrams, dashboards, and slide decks. Edit the source in a live browser studio, export the result as SVG or PNG, or reuse the dependency-free JavaScript renderer in your own code. Rendering runs locally without an API key.

**[Open the live studio](https://softsynk.github.io/svg-dynamic-json-ui-presenations/)** · [Download the offline studio](https://github.com/softsynk/svg-dynamic-json-ui-presenations/releases/latest/download/offline.html) · [Use in Claude Code](claude-code/README.md)

[![SVG Presentation Studio showing an editable CQRS diagram with write and read paths](frontend/public/social-preview.png)](https://softsynk.github.io/svg-dynamic-json-ui-presenations/?example=backend-architecture-reference&slide=3)

## Try it

Open an example, change a label in **Presentation JSON**, and watch the preview update. Choose **Export SVG** for a scalable graphic, **Export PNG** for an image, or **Export JSON** to keep editing later. On a phone, switch between **Source** and **Preview**.

| What you want to show | Editable example |
| --- | --- |
| How a request moves through a system | [Architecture diagram](https://softsynk.github.io/svg-dynamic-json-ui-presenations/?example=architecture) |
| Metrics and trends from structured data | [Platform dashboard](https://softsynk.github.io/svg-dynamic-json-ui-presenations/?example=dashboard) |
| A sequence of implementation milestones | [Engineering roadmap](https://softsynk.github.io/svg-dynamic-json-ui-presenations/?example=roadmap) |

Responsive components reflow at the selected width. Fixed artboards preserve their proportions. The screenshot examples also support side-by-side and overlay comparisons. For offline editing, save the linked HTML file and open it in your browser.

## Render a slide from code

From a clone of this repository with Node.js 22.12 or newer, run the following command. It validates a one-slide document and writes `slide.svg` in the current directory. The renderer needs no package installation.

```sh
node --input-type=module <<'JS'
import { writeFile } from 'node:fs/promises';
import { renderJSON } from './rendering-engine/index.mjs';

const source = JSON.stringify({
  version: '1.0',
  title: 'Release readiness',
  slides: [{
    id: 'overview',
    root: {
      id: 'checks',
      type: 'progress',
      props: { label: 'Acceptance checks passed', value: 75 }
    }
  }]
});

const { svg } = renderJSON(source, { width: 840 });
await writeFile('slide.svg', svg);
JS
```

For a multi-slide document, pass a zero-based `slideIndex` in the render options. Explore the [JSON contract](specifications/JSON_CONTRACT.md), [component catalog](components/CATALOG.md), and [example decks](examples/json/) when building your own.

## Run the studio locally

```sh
git clone https://github.com/softsynk/svg-dynamic-json-ui-presenations.git
cd svg-dynamic-json-ui-presenations
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open the address printed by Vite. For a static deployment, build with `npm --prefix frontend run build` and serve `frontend/dist/`. [Deployment guide](deployment/README.md)

## Use it with a coding agent

The optional **Session Visuals** plugin places progress cards and presentations directly in a local Claude Code Desktop chat. Run `/session-visuals:progress` for a summary of the current session, or `/presentation-open <workspace JSON path>` to display an existing deck without a model call. [Claude Code installation](claude-code/README.md)

For other coding agents, the presentation generation prompt selects the schema and component definitions needed for each brief. [Agent instructions](PRESENTATION_AGENT.md)

## Contribute

Run `npm run check` from the repository root to verify the contract, fixtures, renderer, and Claude adapter. The [architecture](architecture/ARCHITECTURE.md), [design system](design-system/DESIGN.md), and [testing guide](testing/README.md) describe how to extend the project.
