# Visual Studio releases

## 1.0.1

- Corrected narrow-slide navigation, theme controls during view errors and inspector coordinates in nested SVG layouts. Both studios save pending valid edits on page hide and keep draft recovery in sync across tabs.
- Reduced repeated work in text measurement, syntax highlighting and JSON formatting. Dense JSON falls back to native textarea rendering, and the syntax overlay follows the caret when highlighting resumes. The renderer bounds expanded data before per-component checks and stops oversized layouts during composition.
- Added a static review command, conditional HTTP requests, immutable caching for fingerprinted assets and a stricter content security policy. Release packaging independently rebuilds the intended source files and checks the result against the tested static build.
- Added support for ordinary cross-realm objects in the reusable renderer. Pie charts display their units and tree transcripts retain full ancestry. The v1.0 document format and supplied SVG fixtures still pass.

## 1.0.0

- Completed the React, JavaScript and Tailwind studio with a responsive workbench, slide navigation, keyboard and pointer inspection, reference comparison, text transcripts and local JSON, SVG and PNG workflows.
- Preserved the v1.0 schema, the component registry, the design tokens and all 90 reference SVGs. Improved nested layout reflow, ordered list labels, dense chart geometry, chart tick precision and icon transcripts.
- Hardened validation and JSON Pointer handling for plain JSON objects, arrays and bounded data bindings. Formatting and theme edits preserve untouched JSON literals, including numeric spellings and string escapes.
- Kept autosaved, validated source separate from the most recent successful render. The studio preserves drafts across reloads, recovers them on demand and ignores obsolete asynchronous file reads.
- Added locked dependencies, JavaScript type checks, real file download tests, browser and accessibility automation, visual baselines, a bounded portable preview server and a reproducible static release archive.

The [release review](quality-assurance/REVIEW.md) records executed checks and remaining verification. The [deployment guide](deployment/README.md) covers the build and subpath hosting.
