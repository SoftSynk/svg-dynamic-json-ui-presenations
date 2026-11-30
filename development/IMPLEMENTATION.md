# Autonomous development roadmap

The repository contains the reference core and two shells. Execute in order and preserve working behavior. Each gate is independently testable; do not mark complete without evidence.

| Phase | Tasks | Exit criteria |
|---|---|---|
| 0 · Setup | Node 22+, Git; inspect existing tests; install React dependencies, check advisories and compatibility, create lockfile; install Python playwright/jsonschema for independent checks | root check passes; React dev and production build succeed; lockfile committed |
| 1 · Contract | review registry, schemas, props and limits; synchronize generated module; add negative tests for all new fields | schema valid, registry/renderer parity, all examples pass, unknown/invalid input fails |
| 2 · Design | review tokens, typography, icon set, semantic contrast; verify preview control hierarchy and theme | 360/840/1280 light/dark design review, 4.5:1 text contrast, no arbitrary user styles |
| 3 · Layout | test measure/arrange and responsive thresholds; stress long text, nested width, tables, multi-slide, graph branch routing | finite SVG geometry, no clipped/overlapping important labels, fallback preserves content |
| 4 · Components | check catalog one by one; test charts zero/negative/multiseries/pie, tree/flow cycles, timelines, code escaping; add missing visual tests | every type schema/defaults/renderer/transcript/example aligned |
| 5 · React studio | run Vite shell, review hook/state behavior, debounce and async import races; align native/React controls, keyboard and token editing; resolve discrepancies | functional parity, last-valid output, no console errors, actual build artifacts |
| 6 · Export and offline | test SVG as standalone XML, PNG byte header and dimensions, JSON round trip, CSP/no external assets, clipboard/draft restrictions; regenerate portable bundle | exported images open in browser; offline page works without network; safe failures |
| 7 · QA | run Node tests, independent schema/XML, browser matrix; add Playwright/axe automation, visual image baselines and diff thresholds; screen reader manual test; profile worst-case | zero blockers/high findings, documented browser and performance evidence |
| 8 · Release | build dist, deploy static preview with CSP/security headers, verify subpath deployment, publish zip/checksum and release notes | clean install/build, smoke production URL, versioned schema, lockfile, complete release checklist |

## Granular engineering standards
Use one public renderer interface; internal `renderNormalized` accepts only trusted normalized docs. New component types need contract, defaults, pure renderer, transcript branch, example, validation and regression tests. Add JSDoc types for public shapes and enable JS check/type checking in production using `tsc --allowJs --checkJs` or equivalent after annotating the core; the delivered implementation is JS with runtime type guarantees, not compiled TypeScript. Split very large renderer functions when enhancing them, preserve API. No arbitrary JSON `style`/`className` or XML. For plugin extensions, use trusted registration at build-time with collision checks, no runtime untrusted scripts. For schema change run `node scripts/sync-contract.mjs`, `npm run fixtures`, `python scripts/build-offline.py`, `npm run check`. Review reference changes rather than regenerating to hide defects.

## Release risks and mitigation
Npm supply chain: pinned versions initially, verify compatible dependencies and lock. Font metric variance: conservative wrap plus browser bbox tests, add embedded licensed font strategy only if necessary. SVG accessibility: role/title + separate transcript, manually test actual assistive technology. Export memory: bounded raster dimensions, test browser failure handling. Large JSON input: limits, debounce, iterative preflight; move validation/render into Worker only if profiling finds blocking. Dense graph: deterministic list fallback, communicate relationship semantics. Browser CSP/clipboard/localStorage: graceful errors and localhost for full functionality.
