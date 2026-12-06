# Screenshot deck fidelity

The four screenshot-based example decks reconstruct 48 supplied images as editable SVG artboards. Their JSON and original PNGs are paired by deck and slide. In the React studio, choose **Original** and enable **Reference** to compare the rendered slide with the supplied image. The portable editor compares against the bundled SVG fixture. [Source images](../reference-assets/screenshots/) · [Editable scene definitions](../examples/reference-scenes/)

## Reproduce a comparison

Install the test dependencies and Chromium from the [browser guide](../testing/browser/README.md). Run from the repository root, using a separate output directory per deck to retain each report.

```sh
node testing/reference-fidelity.mjs backend-architecture-reference testing/test-results/fidelity/backend
```

The other deck IDs are `visual-reference`, `engineering-reference` and `architecture-patterns-reference`. The script checks that each native artboard has the same dimensions as its source PNG, then writes the rendered PNGs and `fidelity.json`. The report measures mean RGB error, the percentage of near-matching pixels and error on darker pixels. The script records these scores for review. Inspect lettering, icon strokes, local omissions and layout as well as the aggregate values.

## Archived results

The comparison preserved in the v1.1.0 tag recorded a median mean RGB error of 2.27 on a 0–255 channel scale across 48 slides. Between 93.09% and 98.98% of pixels per slide were within four levels in every channel. The review recorded differences in type rasterization, icon strokes and partly cropped source content. Re-run the comparison after changing a scene, the renderer or its font. [Tagged report and per-deck notes](https://github.com/SoftSynk/svg-dynamic-json-ui-presenations/blob/v1.1.0/quality-assurance/SCREENSHOT_REVIEW.md)
