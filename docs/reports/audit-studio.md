# Studio engineering audit

Reviewed 20 December 2026 against `37c85ba` plus uncommitted and untracked files. The [6 December audit](audit-codebase.md) covers A01–A13. The [Studio refactoring plan](../plans/refactor-studio.md) covers further work. Evidence describes the baseline, and outcomes describe the tree after the fixes.

The draft, inline output and field-warning changes passed the local checks below. A release still needs the complete source inventory and a new version.

## Scope and structure

| Area | Responsibility and boundary |
| --- | --- |
| `rendering-engine/`, `components/`, `schemas/` | Presentation JSON v1.0 with 27 component types. A pure JavaScript renderer produces SVG and transcripts. |
| `frontend/interactive/` | Interactive HTML v1 with 68 registered entries. `profiles.mjs` parses source as inert text, and local runners produce previews, players and inline fragments. |
| `frontend/src/`, `playground/`, `studio/` | The React Studio and portable editor. They share the session, storage helpers and renderer. |
| `scripts/`, `claude-code/`, `.github/` | Generation, export, packaging, the Claude adapter and Pages delivery. |

Keep the JSON and HTML validators separate because their rules differ.

## Findings and outcomes

| ID | Severity | Baseline evidence | Outcome |
| --- | --- | --- | --- |
| D1 | High | Each format had one saved draft. A valid import, snapshot or companion replaced it without a prompt. Five Chromium scenarios left no stored copy of the earlier work. | Fixed. `createDraftStore` keeps one previous draft per format, with recovery in both editors. |
| D2 | High | `useStudio` cleared older unfinished text after an unrelated valid edit. A later invalid edit replaced it in JSON and HTML. Two Chromium scenarios covered this. | Fixed. `createUnfinishedSlot` tracks ownership and keeps one unfinished edit per format in each React tab. A warning appears when an edit cannot be kept. |
| R1 | High | `source_files` in `scripts/package-release.py` selects tracked names and reads working-tree bytes. Tracked edits already import untracked modules. | Mitigated for review. An isolated patch against `37c85ba` contains 674 sources, 428 tracked and 246 untracked. Publication needs deliberate source inclusion and a new version. The packager stays unchanged. |
| I1 | High | `runtime.css` puts wrapping on `body` and title spacing on `h1`. An inline fragment has neither in its shadow root. Long text produced a 2312 px page in a 360 px viewport. The player stayed at 360 px. | Fixed. Text wraps at 320 and 360 px, with the player's 20 px title gap. |
| I2 | High | `fragment` in `authoring.mjs` reset the inherited color scheme. A dark host on a light system showed a white surface with `#222222` text. | Fixed. Fragments inherit the host `color-scheme`. A host must set it to opt into dark. |
| I3 | High | Many template validators ignore unknown optional fields, so a misspelled setting disappeared silently. | Mitigated. CLI `compose` and `check` warn on stderr and still accept the input. |
| I7 | Medium | `playback` in `player.mjs` requires a complete date window even for a full export. Request-volume data with one missing recent day validates, then fails to export as a player. | Follow-up. Require a complete window only for selected exports. |
| F3 | Medium | `glyphAdvance` in `primitives.mjs` gives the wider capital estimate only to `A–Z`. A bold Cyrillic sample at 16 px was estimated at 283 px and measured 329 px in Arial. | Follow-up. Change it separately because wrapping and fixtures may move. |
| F4 | Medium | The tree transcript follows input order, while the SVG uses parent-first order. | Follow-up. Share one traversal and keep ancestry labels. |
| F5 | Low | `components/CATALOG.md` omits `navigationLabel` and `tools` for `app-screen`, plus `summary` and `rowChevron` for `record-list`. | Follow-up. Document the fields and check names against the registry. |

### Limits of the fixes

- Another replacement evicts the oldest previous draft. The portable editor keeps a previous draft and has no unfinished-edit slot.
- I3 warnings compare fields with the starters and explicit exceptions. Output stops after 20 warnings and a summary. Open metadata is excluded, and the check may miss some unused fields.
- An inline document supports one composition root. A second copy on the same page fails to mount. Wrapping and color inheritance were checked in local host pages.

## Reproduction and regression checks

**D1.** Save a valid draft, reload and import a file. Repeat after restoring, with a JSON snapshot and with an HTML companion. Recover the earlier draft each time.

**D2.** Leave an incomplete edit and reload. Make one valid unrelated edit, then one invalid edit. Recover the original bytes in both formats.

**I1 and I2.** Open a composition with a long word at 320 and 360 px inside a dark page on a light system. Compare width, title spacing and colors with the player, then change the page scheme.

**I3.** Try `option` in an `interactive-brief` step, `critcal` in a `request-waterfall` span, `innerradius` in `pie` options and `units` in `trend` data. Each should warn with its path and succeed. Supplied starters should stay quiet.

**I7, F3 and F4.** Remove one recent day from Request volume and run `export --all`. Render Cyrillic capitals near a wrap boundary. List a tree child before its parent and compare SVG order with the transcript.

## Delivery evidence

The index had no staged changes at baseline or at this update. At baseline Git tracked 428 files, 166 of them modified, and reported 242 untracked files.

| Source selection | Result |
| --- | --- |
| Committed `37c85ba` | Core and adapter tests, types, build and offline freshness passed. |
| Complete working inventory | The baseline checks below passed. |
| Tracked edits without untracked files | Tests, build and packaging failed. `rendering-engine/screens.mjs` and `frontend/interactive/build.mjs` were missing. |

A v1.2.0 archive already exists, and the publisher protects it from replacement. The candidate patch applied cleanly in an isolated clone with matching hashes and executable modes. Type, core and catalog checks passed, and `frontend/dist` was byte-identical. The live index was unchanged.

## Choices to preserve

- **F1, contrast validation.** One token override applies to both themes. Setting `info` to `#1e40af` renders in light and fails the 4.5 to 1 check in dark. `testing/shared.test.mjs` and `testing/browser/source-editing.spec.mjs` cover this behavior, and the edit remains saved. Preserve `resolveTheme`. The color pickers in both editors now use the document theme, and strict preview contrast remains.
- **F2, explicit diagram colors.** Automatic dark mapping can reduce contrast. Text `#171717` on `#fbbf24` falls from 10.74 to 2.29, and `#14532d` on `#86efac` falls from 6.49 to 1.69. [Design guidance](../../design-system/DESIGN.md) assigns this check to authors, and the [authoring cheatsheet](../../AUTHORING_CHEATSHEET.md) documents `darkFill` and `darkStroke`. Review both themes.
- **I6, inline reopening.** Studio now recognizes the exact current wrapper and the one immediately before it when the base runtime matches. Line-ending conversion or another runtime change can still prevent reopening. The [Interactive guide](../interactive-studio.md) tells authors to keep the editable section. Broader recovery is a product decision.

## Setup and maintenance

The CI order is correct. The dependency-free core check runs first, and the others follow their installs. The Claude vendor copy is generated and ignored by Git.

| Topic | Assessment | Action |
| --- | --- | --- |
| Local commands | Medium. `npm run check` leaves out the interactive tests and catalog check. The [testing guide](../../testing/README.md) has no row for either command. | Add one documented Studio command and keep the core check free of installs. |
| Browser coverage | Scope choice. Linux CI runs selected specs. Visual, fixture and performance specs belong to the [local matrix](../../testing/browser/README.md). | Record local results for a release. |
| Type checking | Medium debt. All 16 JavaScript and JSX files in `frontend/src` opt in, and the renderer uses `checkJs`. None of the 42 interactive modules opted in. | Start with shared contract modules. |
| Versions and counts | Scope choice. Engine ranges and packager inventory totals are deliberate. | Update them with the corresponding change. |

## Local checks

The baseline used fresh public installs from both npm lockfiles with `--ignore-scripts`, Node 22.23.4 and npm 10.9.9. The retest ran after the fixes. Its browser matrix used Node 22.23.4, with 149 passes across Chromium, Firefox and mobile Chromium and 72 across WebKit and mobile WebKit. Skips cover touch or desktop cases and Chromium-only performance and clipboard checks.

| Gate | Baseline | Retest |
| --- | --- | --- |
| Draft-loss scenarios in Chromium | Earlier work lost in all 7 | Earlier bytes kept in all 7 |
| Core and Claude adapter tests | 244 and 33 passed | 252 and 33 passed |
| Interactive Node tests | 127 passed | 136 passed |
| Portable editor flows | Not recorded here | 22 passed |
| Release regressions | 12 passed | 12 passed |
| Independent schema and XML checks | Not recorded here | 46 documents and 163 SVGs passed |
| Types, catalog, build and offline freshness | Passed | Passed |
| Isolated full archive | 975 files verified | 979 members and detached SHA-256 verified |
| Playwright matrix | Not recorded here | 221 passed, 26 expected project-specific skips, no failures or flakes |
| Interactive size checks in Chromium | Not recorded here | 95 blocks and 68 standalone examples passed |
| Offline Studio ZIP | Not recorded here | 307 files, 114 catalog flows and 192 delivery requests passed |

## Remaining verification

Hosted delivery, external hosts, physical devices and manual screen-reader use still need evidence under the [release checklist](../../checklists/RELEASE.md).
