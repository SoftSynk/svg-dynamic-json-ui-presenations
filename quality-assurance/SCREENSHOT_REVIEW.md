# Screenshot example review

The studio has 48 editable SVG artboards across four screenshot decks. **Architecture, audits & translation** contains 19 slides in the supplied order. Each artboard renders at the source PNG's dimensions with **Original** selected. The hosted **Reference** view loads the source PNG for the selected slide. The offline studio uses the checked-in SVG fixtures as its comparison baseline.

## Fidelity

Chromium captured all 48 artboards at device scale 1. The comparison decoded each source image to sRGB and compared every rendered pixel. Mean absolute RGB error on the 0–255 channel scale was 0.86–5.05 per slide, with a median of 2.27. Between 93.09% and 98.98% of pixels per slide differed by at most four levels in every RGB channel. The test also reports a separate error for darker pixels to expose differences around lettering and strokes.

Canvas dimensions, body layout, content, and object positions were checked against the references. Font rasterization and some icon paths differ. The roadmap keeps the nine complete rows visible in the supplied crop. The cropped heading outside the color-token card and partial fragments outside other designs were omitted.

Reproduce the pixel comparison from the project root.

```sh
node testing/reference-fidelity.mjs architecture-patterns-reference
```

Run the script for `engineering-reference`, `visual-reference`, `architecture-patterns-reference`, or `backend-architecture-reference`. It writes native-size rendered PNGs and per-slide metrics to `testing/test-results/reference-fidelity/`. Pass a directory after the deck ID to keep each deck's report. Install the Chromium browser described in the [testing guide](../testing/README.md) first.

## Backend architecture and event sourcing

The four backend diagrams render at the supplied dimensions. Chromium compared the native-size sRGB output with the four source PNGs.

| Slide | Canvas | Mean RGB error (0–255) |
| --- | ---: | ---: |
| Backend application layers | 1544 × 1240 | 1.16 |
| Unstructured backend and Apiato backend | 1554 × 856 | 1.04 |
| CQRS write and read sides | 1590 × 794 | 0.87 |
| Event replay with and without a snapshot | 1552 × 438 | 1.83 |

The tangled dependency graph uses independently composited SVG strokes. The colored storage and container cards specify dark-mode paint to retain icon contrast. The CQRS artboard omits the clipped paragraph above the diagram. Typeface and antialiasing produce the remaining visible pixel differences.

Run `node testing/reference-fidelity.mjs backend-architecture-reference` to repeat the backend comparison. Open the [backend reference deck](http://127.0.0.1:4178/studio/?example=backend-architecture-reference) for side-by-side review.

## Architecture and checks

- Shared scene helpers construct repeated cards, icon rows, bars, and text from structured values. The primitive tiles and the four visualization cards share their authoring code with the original visual components deck.
- The browser loads canonical editor JSON for the selected screenshot deck. The reference font loads when a slide uses it, and the original PNG loads when comparison is enabled. Vite reports approximately 106 kB gzip across the initial JavaScript modules for the standard studio route, down from 158 kB before this change.
- The renderer serializes artboard elements in one pass and reuses dark-theme color conversions within a render. SVG exports embed the local font and license where used. PNG export uses the same self-contained SVG.
- Geometry passed at 360, 840, and 1280 px in light and dark in Chromium, Firefox, and WebKit. Browser checks cover lazy loading, original-size deep links, PNG exports, display-only zoom, same-scale comparison and overlay, pane switching, and keyboard and touch operation.
- The studio review includes both interface themes, narrow touch views, and 200% text reflow. Six browser baselines capture the art at native dimensions. Two capture the studio layout.
- Independent Draft-07 and XML validation covered 41 example documents and 140 fixture SVGs. Adding the backend deck preserved the bytes of all 136 preceding fixture SVGs.

Run `npm run fixtures`, `npm run check`, and `npm --prefix frontend run build` to regenerate and verify the application. Open [the local architecture patterns deck](http://127.0.0.1:4178/studio/?example=architecture-patterns-reference) for visual review.
