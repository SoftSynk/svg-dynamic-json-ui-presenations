# Testing Visual Studio

| Check | Command from the project root |
| --- | --- |
| Contract parity, SVG fixtures, runtime limits and regressions | `npm run check` |
| JSDoc type checks for the React shell and reusable core | `npm --prefix frontend run typecheck` |
| Production static build | `npm --prefix frontend run build` |
| Draft-07 validation and independent XML checks | `python testing/browser-check.py --contracts-only` |
| Portable browser flows with real files, downloads and clipboard | `python testing/portable-flows.py` |
| React browser matrix, axe, visual diffs, geometry and timing | `npm --prefix testing test` |
| Generated single-file bundle freshness | `python scripts/build-offline.py --check` |

Install the frontend and browser test packages with their lockfiles. The [browser guide](browser/README.md) explains browser binaries, the pinned Python dependencies, baseline updates and optional branded runs. The portable Python tests can use a local Chrome through `CHROMIUM_PATH`.

Generate updated references with `npm run fixtures` after a renderer change. Review the SVG changes, regenerate with `python scripts/build-offline.py` and rerun the local checks. Keep the browser screenshots and byte fixtures as separate regression signals.

The nominal desktop budget for ordinary editor updates is 250 ms including the 160 ms debounce. The performance suite also runs a bounded, 200-component document and exercises the PNG cap. Host and throttled results are recorded in the [release review](../quality-assurance/REVIEW.md).
