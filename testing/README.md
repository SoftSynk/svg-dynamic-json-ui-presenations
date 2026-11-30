# Testing Visual Studio

| Check | Command from the project root |
| --- | --- |
| Contract parity, SVG fixtures, runtime limits, Claude adapter and clean bundle build | `npm run check` |
| JSDoc type checks for the React shell and reusable core | `npm --prefix frontend run typecheck` |
| Production static build | `npm --prefix frontend run build` |
| Draft-07 validation and independent XML checks | `python testing/browser-check.py --contracts-only` |
| Portable browser flows with real files, downloads and clipboard | `python testing/portable-flows.py` |
| React browser matrix, axe, visual diffs, geometry, timing and offline Claude previews | `npm --prefix testing test` |
| Concurrent static responses on the running loopback production host | `node testing/verify-delivery.mjs` |
| Distribution inventory, stale build and extra asset regressions | `python3 testing/release-check.py` |
| Generated single-file bundle freshness | `python scripts/build-offline.py --check` |

Install the frontend and browser test packages with their lockfiles. The [browser guide](browser/README.md) explains browser binaries, the pinned Python dependencies, baseline updates and optional branded runs. The portable Python tests can use a local Chrome through `CHROMIUM_PATH`.

Generate updated references with `npm run fixtures` after a renderer change. Review the SVG changes, regenerate with `python scripts/build-offline.py` and rerun the local checks. Keep the browser screenshots and byte fixtures as separate regression signals.

The nominal desktop budget for ordinary editor updates is 250 ms including the 160 ms debounce. The performance suite also runs a bounded, 200-component document, exercises the PNG cap and measures retained DOM nodes, event listeners and JavaScript heap after repeated layout changes. Host and throttled results are recorded in the [release review](../quality-assurance/REVIEW.md).
