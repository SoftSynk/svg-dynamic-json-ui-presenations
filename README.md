# Visual Studio

Visual Studio turns versioned JSON into responsive, native SVG presentations in the browser. The React and Tailwind studio includes a live editor, a catalog of 36 examples, slide and viewport controls, theme overrides, SVG reference comparison, a layout inspector and a text transcript. The renderer is a dependency-free JavaScript module. Editing and exporting run locally.

## Run the React studio

Use Node 22.12 or newer.

```sh
cd frontend
npm ci
npm run dev
```

Open the address printed by Vite. Use the example picker to load a presentation or component, or choose **Import JSON** to load a local file. The preview keeps its last successful render while you fix input or view errors. **Export SVG** and **Export PNG** use that visible render. **Export JSON** saves the current editor text, including unfinished edits. **Restore draft** restores the most recent validated local draft.

Build with `npm run build` in `frontend/`. From the project root, `npm run review` serves that production build at [the local review URL](http://127.0.0.1:4178/studio/). Serve `frontend/dist/` on a static host. The build supports a subdirectory. See the [deployment guide](deployment/README.md) for headers and the local subpath acceptance test.

## Open the portable studio

Open [playground/offline.html](playground/offline.html) directly in a browser. The file embeds the engine, examples and reference images. Run `npm run preview` from the project root to test the same portable interface on loopback when the browser restricts clipboard or storage on file URLs.

## Reuse the renderer

```js
import { renderJSON } from './rendering-engine/index.mjs';

const { svg, width, height } = renderJSON(source, { width: 840, theme: 'light', slideIndex: 0 });
```

The [JSON contract](specifications/JSON_CONTRACT.md) describes v1.0 input and bindings. The [catalog](components/CATALOG.md) covers 24 components and 40 glyphs. Layout uses natural content height with optional minimum canvas ratios. Width is a layout input, so changing it reflows the presentation.

| Area | Owning source |
| --- | --- |
| Component contracts and defaults | [Registry](components/registry.json) |
| Versioned document schema | [Draft-07 schema](schemas/presentation.schema.json) |
| Semantic palette and sizing | [Design tokens](design-system/tokens.json) |
| Rendering boundaries and extension points | [Architecture](architecture/ARCHITECTURE.md) |
| Verification and coverage limits | [Release review](quality-assurance/REVIEW.md) |

Run `npm run check` at the project root for the contract and deterministic fixtures. Use the [testing guide](testing/README.md) to reproduce schema, browser, accessibility and performance checks. See [release notes](RELEASE_NOTES.md) for changes in 1.0.1.
