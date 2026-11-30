# Visual Studio 1.0.1 verification

Verified on 30 November 2026 on macOS Apple Silicon. The production build passed the local release checks at `/studio/`. The public JSON contract remains v1.0.

## Findings resolved

| Observed failure | Correction and regression coverage |
| --- | --- |
| Wrapping a valid table cell with 12,000 combining marks repeatedly measured its existing prefix. Wide monospace characters could escape a mobile panel. | Width calculation now advances through each word in linear time, with separate estimates for wide monospace glyphs. The Node case took 4.64 ms in the recorded run. |
| Large bound values and over-height content could consume substantial work before rejection. Empty grid rows added gaps. | The renderer checks the expanded document before validating and copying bound properties. Layout stops when a measured block or cumulative row height exceeds the contract. |
| Reusing ordinary JSON objects constructed in another window failed. Some pie chart units and ambiguous tree paths were only partly represented. | The public object API accepts ordinary cross-realm objects and dense arrays. Pie charts display their supplied units and tree transcripts include the full ancestor path. |
| A failed first slide left navigation and token controls attached to the previously rendered deck. Nested SVG inspector coordinates were relative to the group. | Navigation and theme controls follow the validated document. Inspection uses canvas coordinates. Image export and transcript continue to describe the displayed slide. |
| Immediate reload could lose a valid pending edit. Restore could point to an older draft after another tab saved or cleared it. Delayed clipboard results could displace newer notices. | Both shells flush valid pending edits on page hide and subscribe to same-origin storage changes. The active editor text is preserved. React associates notices with their initiating action. |
| Dense compact JSON created thousands of highlight elements. Unfinished escaped strings caused repeated rescanning, and formatting could allocate far beyond its final output limit. | Both editors scan forward and fall back to plain text before 4,000 overlay fragments are exceeded. Formatting stops when output would exceed the document budget. A scroll-position regression covers re-enabling the overlay while editing. |
| The release ZIP could include unrelated local files or an obsolete bundle. Every HTTP request fetched the full asset again. | The packager selects the release source inventory, rebuilds it in isolation, verifies the offline bundle, and compares every static asset with the tested build. The loopback host supports immutable hashed assets and conditional revalidation. |

## Release evidence

| Check | Result |
| --- | --- |
| Contract and runtime | 142 Node tests passed. The derived schema and module match the registry. All 90 original SVG fixtures, the schema, registry and tokens matched the supplied ZIP byte-for-byte. |
| Independent validation | Draft-07 validated 36 example documents. ElementTree parsed 90 fixture SVGs and six reference SVGs and checked their allowed elements and attributes. |
| Build and distribution | Fresh lockfile installs, JavaScript type checks and Vite build passed. Node 22.23.4 and 26.10.0 produced identical distribution files. Three packaging regressions passed. Both npm audits reported zero known advisories. |
| React app | 81 Playwright checks passed, zero failed and 11 were skipped for profile or browser capabilities. Coverage includes Chrome 158, Edge 158, Playwright Chromium 159, Firefox 159 and WebKit 27.2, plus Pixel 7 and iPhone 15 touch profiles. |
| Portable app | Twelve Chrome checks passed against file and loopback origins, including actual downloads, UTF-8 JSON import, clipboard, drafts, keyboard inspection and the offline content policy. |
| Visual and accessibility | Eight reviewed image baselines matched. Browser geometry checks exercised 228 catalog renders plus a stress case per engine. Axe reported zero violations in the tested themes. Direct checks of editor and SVG colors supplemented axe's incomplete overlay contrast assessment, measuring minima of 5.59:1 in light and 7.38:1 in dark. Keyboard, transcript and 200% text-size reflow checks passed. |
| Local delivery | The served build answered 192 requests from 16 concurrent loopback clients with identical HTML and script bytes across clients and correct conditional cache responses. |

Runtime evidence is in the [Node log](node-check.log), [build log](react-build.log), [independent check log](browser-check.log), [portable flows](portable-check.log), [browser matrix](browser-matrix.log) and [delivery check](delivery-check.log). The [testing guide](../testing/README.md) contains reproduction commands and the [visual baselines](../testing/browser/visual-baselines/) cover the supplied design language.

## Performance

The Node benchmark measured 0.35 ms p95 on representative data and 2.54 ms p95 on a 200-component, ten-slide document. The browser benchmark measures from editor input through the first frame with the updated slide, including the 160 ms debounce. The stress slide includes 200 components, a 100-point chart, graph fallback and long text.

| Chromium input-to-updated-frame p95 | Host CPU | Simulated 4× slowdown |
| --- | ---: | ---: |
| Ordinary edit | 167 ms | 173 ms |
| Stress edit | 172 ms | 193 ms |

After 60 width changes with the inspector enabled on the 200-component slide, Chromium reported 8,515 DOM nodes and 199 event listeners both before and after collection at the two checkpoints. Retained JavaScript heap moved from 5.11 MiB to 5.48 MiB. A separate 33 KB editor case with 16,000 numeric values verifies that the native textarea remains usable and syntax highlighting returns for smaller inputs. These measurements apply to this machine and the documented document limits.

## Remaining acceptance

Public HTTPS/CDN delivery capacity, performance on target low-end hardware, standalone Safari, physical iOS and Android devices, and manual screen-reader use remain unverified. The local checks include WebKit and mobile emulation. The renderer uses deterministic font-width estimates and JavaScript number precision. Complex shaping and bidirectional layout have the limits described in the [layout contract](../layout-engine/LAYOUT.md).
