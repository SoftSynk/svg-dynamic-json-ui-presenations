# Studio refactoring plan

Prepared 20 December 2026 for the working tree on `37c85ba`, including its uncommitted and untracked files. Findings and evidence belong to the [Studio audit](../reports/audit-studio.md). The [December 6 plan](refactor.md) remains the record for A01–A13. This plan records no check results.

The verified high-priority fixes are implemented locally and listed in Gate 0. The pull requests that follow are small and independently revertible.

## Boundaries to keep

| Surface | Contract and output |
| --- | --- |
| Presentation | JSON v1.0 from `components/registry.json` and `schemas/presentation.schema.json`. The pure JS renderer produces SVG and a transcript. PNG export and the offline deck player are downstream. |
| Interactive | HTML section v1 from `frontend/interactive/registry.json` and `profiles.mjs`. Seven local runners produce previews, standalone players and inline fragments. |
| Bridge | `companions.mjs` converts data explicitly. Blocks from one format cannot be pasted into the other. |
| Portable editor and Claude adapter | Presentation JSON only. Both work offline. |

- Keep the two validators, registries and renderers separate.
- Grow the HTML library through reusable blocks. Keep `composition`, `product-review` and `learning-guide` as the reference arrangements. Agents create other layouts with `compose`. Add a reference only for an arrangement these three cannot teach.
- Keep `npm run check` free of npm installs. `testing/diagnostics.test.mjs` already imports Interactive modules, so root tests may only reach modules without package dependencies.

## Gate 0 · High-priority fixes

Keep these behaviors as regression criteria for every PR. The audit holds the evidence and reproduction steps.

| ID | Owner | Status | Behavior to preserve |
| --- | --- | --- | --- |
| D1 | Editor | Implemented locally | The previous valid draft stays recoverable after import, snapshot, companion replacement and reload. |
| D2 | Editor | Implemented locally | An unrelated edit neither clears nor replaces an unfinished edit awaiting recovery. |
| I1 | Interactive | Implemented locally | Inline fragments wrap long text and space titles like the player. |
| I2 | Interactive | Implemented locally | Inline fragments inherit the host color scheme, and earlier supported fragments still reopen. |
| I3 | Interactive | Implemented locally | CLI `compose` and `check` warn about ignored fields and keep accepting v1 input. |
| F1 | Editor | Implemented locally | Color pickers use the document theme. The contrast guard remains. |
| R1 | Release | Mitigated with an isolated candidate | The reviewed candidate includes all 242 preexisting untracked sources and four new files. The live index is intentionally unchanged. |

R1 leaves two release gates, deliberate source inclusion and a version change. Refactoring can start before either.

**Storage limit.** Each format keeps one previous saved draft. React also keeps one unfinished edit per format in each tab. A further replacement evicts the older previous draft.

## Pull requests

Estimates are working days for one engineer who knows this repository. They include focused tests and review changes, exclude waiting time and are uncalibrated.

| PR | Change | Owner | Estimate | Acceptance |
| --- | --- | --- | --- | --- |
| P1 | Add a documented `check:studio` root script for the locked-install checks CI lists separately. Cover types, catalog, build and `testing/interactive`. Have `studio.yml` call it. | CI | 0.5–1 | A clean checkout runs `npm run check` before any install. With dependencies and browsers installed, CI and local runs use the same Studio command. |
| P2 | Share one storage observer and one page-hide flush between `observeDraft`, `watchSavedDraft` and `useHtmlStudio`. Place them in `playground/shared.mjs`, because the offline builder cannot import `frontend/src`. | Editor | 1 | One `storage` listener implementation remains. D1 and D2 tests pass unchanged. |
| P3 | Move `readDraft`, `draftText`, `sourceRecord` and `restoredView` from `useHtmlStudio.js` to a new `frontend/src/htmlDraft.js`. Test damaged, oversized and pristine records in Node. | Editor | 0.5–1 | Storage keys and record shapes stay identical. The hook keeps loading, preview and export coordination. |
| P4 | Add `componentDocument(type)` beside `componentExample`. Use it in `ComponentPicker.jsx`, `component-thumbnails.mjs` and `interactive-library.mjs`. Include the open state for disclosures. | Interactive | 0.5 | Those three callers stop building a one-block composition by hand. Copied JSON and thumbnails are unchanged. |
| P5 | Put the source and view limits in a small module without dependencies. Use it in `profiles.mjs` and `useHtmlStudio.js`. Extend it to `host.mjs` and `runtime.mjs` only if runner bytes stay the same. Measure UTF-8 bytes in the hook, which currently counts characters. | Interactive | 0.5–1 | Tests cover views just below and at 16,384 bytes with non-ASCII text. Runner hashes match before and after. |
| P6 | Under `frontend/interactive`, add `// @ts-check` to `catalog.mjs`, `components.mjs`, `profiles.mjs`, `companions.mjs` and `studio.mjs`, one or two files per PR. | Interactive | 1–2 | Coverage moves from 0 of 42 Interactive modules to these five without suppressions. |
| P7 | Add a contract test that renders each registry example and checks its visible text in the transcript. List deliberate exceptions. | Renderer | 0.5–1 | All 27 types are covered, including `app-screen` and `record-list`. SVG fixtures stay byte-identical. |
| P8 | Use `readSizedFile` in `frontend/scripts/interactive.mjs`. Share the atomic write with `present.mjs` only if file modes and error behavior can stay the same. | CLI | 0.5 | Oversized, growing, aliased and invalid input keeps the existing output file. Commands and messages remain compatible. |

### Order and parallel lanes

1. Land P1 first so later PRs share one Studio command.
2. Run these lanes in parallel.
   - Editor takes P2, then P3.
   - Interactive takes I7, P4, P5, then P6.
   - Renderer takes P7 with F4, then F3.
   - CLI takes P8.
3. Land P3 before P5 because both edit `useHtmlStudio.js`.

P2 changes a file bundled into `playground/offline.html`. Regenerate it in the same PR with `python3 scripts/build-offline.py`.

P1–P8 total 5–8 engineer days. The follow-ups below are extra.

### Audit follow-ups

Keep these as separate behavior changes and estimate each after reproducing it.

| Order | ID | Change | Acceptance |
| --- | --- | --- | --- |
| 1 | I7 | Require a complete date window only for selected exports. | With one recent day missing, the full player exports and opens offline. The selected export still fails clearly. Malformed data is still rejected and supported inline fragments reopen. |
| 2, with P7 | F4 | Share one parent-first traversal between the tree SVG and transcript. | A child listed before its parent has the same order in both. Ancestry labels remain. |
| 3 | F3 | Correct width estimates for non-Latin capitals. | Bold Cyrillic samples fit at wrap boundaries. Every changed fixture is reviewed. |
| Any time | F5 | Document the missing `app-screen` and `record-list` fields in `components/CATALOG.md`. | A check matches documented field names to the registry. |

## Code to leave alone

- `host.mjs`, `runtime.mjs` and `composition/index.mjs` each mount a view and fall back to defaults. Their lifetimes and messages differ, so keep them separate.
- `ComponentPicker.jsx` and `HtmlWorkspace.jsx` already share `mountPreview`, which closes ports and timers on abort.
- `screens.mjs` already isolates SVG app screens from the HTML product examples.
- `package-studio.py` and `package-release.py` stay independent so the release check can verify the offline ZIP. Update the inventory totals with each catalog change.
- The Claude adapter keeps its JSON path and generated vendor copy.

## Release and deployment

`../release` already contains a v1.2.0 ZIP and checksum, while the package files still say 1.2.0 and the only Git tag is v1.1.0. The publisher rejects different bytes at an existing version. Before release, choose a new version, update the package files, lockfiles and [release notes](../../RELEASE_NOTES.md) together, and preserve the existing archive. Review the Session Visuals 0.4.0 version separately.

Follow the [release checklist](../../checklists/RELEASE.md) and [deployment guide](../../deployment/README.md). Keep the previous complete build for rollback.

## Acceptance for every PR

- Run `npm run check` and the affected commands in the [testing guide](../../testing/README.md). Record the revision, results and skips.
- Normal SVG fixtures, JSON and HTML sources, storage keys, routes and visible controls stay unchanged unless the PR names the change.
- Editor PRs run Chromium and mobile flows. Preview or player PRs also run Firefox and WebKit, offline.
- When a PR names a duplicate, its diff removes that duplicate.

**Rollback.** Revert the PR and regenerate its derived files. No PR here migrates stored data, so earlier code can still read existing drafts.

## Stop conditions

Split or rethink the PR if its scope grows or any of these occurs.

- A draft disappears, or a change needs a new storage format.
- A fixture, source format or public CLI response changes unexpectedly.
- Runner bytes change unexpectedly. Inline import compares a fragment to the current build, so older exports may stop reopening. Document any deliberate change in the release.
- `npm run check` needs an installed package.
- An extraction needs format flags to serve JSON and HTML, or adds more code than it removes.

Finish when the PRs and follow-ups meet their criteria. A release also needs the R1 gates and the release checklist.
