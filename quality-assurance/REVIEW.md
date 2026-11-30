# Visual Studio 1.0.0 verification

Verified on 30 November 2026 on macOS Apple Silicon.

## Runtime, contract and build

| Check | Result |
| --- | --- |
| Runtime and generated contract | 126 passing Node tests. The generated schema and module match the registry. The 24 component types, 40 glyphs and all 90 original SVG byte fixtures pass. |
| Independent parse | Python Draft-07 accepted all 36 example documents. ElementTree parsed all 90 generated SVGs and six reference assets and checked the SVG allowlist. |
| Production build | Clean lockfile install, JavaScript type checks for the shell and core, and Vite production build passed. Node 22.23.4 and 26.10.0 produced identical static build files. Frontend and browser QA registry audits reported zero vulnerabilities on the review date. |
| Portable build | The generated HTML is current. Eight Chrome checks passed from actual file or loopback origins, covering saved downloads, clipboard, drafts across reloads, invalid preview recovery, keyboard inspection, hashed CSP, restricted assets and literal preservation. |
| Reference fidelity | The schema, component registry and design tokens match the supplied archive. Regenerating all 90 reference SVGs produced no byte changes. |

See [Node output](node-check.log), [independent parser and portable smoke output](browser-check.log), [real portable flows](portable-check.log), [build log](react-build.log), [frontend audit](frontend-audit.json) and [QA audit](testing-audit.json).

## Browser and design coverage

The final Playwright matrix recorded 51 passes, zero failures and nine skips for browser-specific capabilities and test profiles.

| Target | Coverage |
| --- | --- |
| Desktop Chrome 158 and Microsoft Edge 158 | Branded-browser React workflows against the static build, served at `/studio/` under the deployment CSP. |
| Playwright Chromium, Firefox and WebKit | Drafts, source changes, slide and view controls, tokens, inspector, transcript, actual downloaded JSON, SVG and PNG, console and request checks. |
| Pixel 7 and iPhone 15 browser profiles | Emulated touch, 360 px preview, mobile reflow and SVG rendering. |
| Accessibility | Axe in both shell themes, keyboard operation, focus and an accessibility-tree transcript. The 200% root text test checks for page overflow. Tested editor and SVG text colors had minimum contrast of 5.59:1 in light and 7.38:1 in dark. Clipboard coverage uses Chromium permission support. |
| Visual regression | Eight reviewed PNG baselines at 360, 840 or 1280 px, including light and dark presentations. Layout tests checked all 228 catalog renders plus a stress case for canvas bounds and meaningful text overlap in all three Playwright engines. |

The supplied screenshots guided the neutral panels, typography, outlines and semantic accents. The visual baselines were captured on the host above. See the [browser matrix log](browser-matrix.log), [browser guide](../testing/browser/README.md), [visual baselines](../testing/browser/visual-baselines/) and [catalog contact sheets](catalog-visuals/).

## Performance and resource limits

The Node benchmark on this host recorded 0.29 ms p95 on representative data and 4.04 ms p95 on the 200-node, 10-slide stress case. The browser performance check measures input through the first updated animation frame. The stress document includes 200 components, a 100-point chart, long text and graph fallback. The same test verifies the raster size cap and last-valid recovery after exceeding the node limit.

| Browser input-to-frame p95 | Normal speed | Simulated 4× CPU slowdown |
| --- | ---: | ---: |
| Ordinary editor update | 168 ms | 172 ms |
| Stress document | 172 ms | 201 ms |

## Remaining acceptance

The verified deployment is a local static subpath. A public HTTPS origin and target low-end hardware were outside the available environment. Safari 26.5 on this Mac required its disabled remote automation setting for scripted testing. The Playwright WebKit run covers that engine and an iPhone viewport profile. Standalone Safari, physical iOS and Android browsers, and a manual screen-reader session remain open.

The v1.0 renderer uses conservative font metrics, system glyphs and JavaScript number semantics. Dense graphs can fall back to readable edge lists, and aspect ratios set a minimum height. Exact cross-platform shaping and RTL layout remain outside the rendering contract.
