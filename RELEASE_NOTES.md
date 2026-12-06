# Visual Studio releases

## 1.2.0 candidate

- Reset reloads the selected example and retains the browser recovery draft. Both editors keep a valid edit available for export when storage is full. Diagram controls remain usable when the drawing is scaled down, and Studio links can open component examples directly.
- Dominant pie slices remain visible for highly skewed values. Enlarged artwork supports keyboard panning across Chromium, Firefox and WebKit.
- Replacing unfinished JSON asks for confirmation and preserves the last valid draft. The offline editor reports failed example loads even with its source panel hidden.
- Presentation controls stay within reach on short screens, including on slides with tall artwork. The standalone exporter accepts UTF-8 JSON with a byte order mark and keeps the exact source bytes in the download.
- The build checks fixture bytes and inventory, all six icon fields and the portable editor script. Distribution checks exercise the selected adapter and exporter sources, and an existing versioned archive is protected from conflicting publication.

- Illustrated walkthroughs can be authored from a brief and exported with `npm run present -- input.json output.html`. The self-contained file opens in slide playback and includes the editable JSON. Multi-slide Claude previews offer the same player through **Present**. Re-export an older deck to use the new controls.

- Session Visuals adds `show_question`, a one-call tool that lays out a decision as an options card: question, context, a recommended option first, alternatives, why, and an optional sketch of up to three panels of mock rows. A neutral decision-question template joins the template registry.
- Session Visuals names its tools in a short session note, so a session finds them without a slash command, and adds `/session-visuals:question`. `show_question` and `show_progress` accept `inline: true` and return an HTML fragment for an inline widget tool, falling back to the link.
- Session Visuals 0.4.0 includes an authoring cheat sheet (`AUTHORING_CHEATSHEET.md`) for free-form decks. Tests check it against the registry, schema, icon list and limits.

Local acceptance passed 255 Node tests, 148 browser tests, 19 portable editor tests, 11 packaging regressions and 21 native Claude hook tests. Seventeen browser cases were skipped by profile. The browser matrix included Chromium, Firefox, WebKit, branded Chrome and emulated Android and iPhone profiles. Physical devices, standalone Safari and Edge, manual screen-reader and low-end hardware checks, and live Claude Desktop card inspection remain open. [Release checklist](checklists/RELEASE.md)

## 1.1.0

- Open the browser studio from GitHub Pages, or use the single-file HTML studio offline. The example catalog includes 48 editable screenshot-based slides across four decks.
- Inspect source and artwork side by side, compare a render with its reference, and export native SVG or PNG. Structured list items place supporting evidence beneath a heading while preserving the original string-list format.
- Use the project-scoped Session Visuals 0.3.0 plugin to display work progress and saved decks in Claude Code Desktop. The presentation authoring prompt can request just the component definitions it needs.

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

The [1.0.1 release review](quality-assurance/REVIEW.md) records the checks performed for that release. Use the [release checklist](checklists/RELEASE.md) for a new candidate. The [deployment guide](deployment/README.md) covers the build and subpath hosting.
