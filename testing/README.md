# Testing SVG Presentation Studio

Run commands from the repository root. The [browser guide](browser/README.md) covers the locked npm packages, browser binaries, Python dependencies and platform-specific baselines.

| What you are checking | Command |
| --- | --- |
| Generated contract, reference decks, byte-for-byte SVG fixtures, renderer, standalone exporter and Node-based Claude integration | `npm run check` |
| React shell and renderer types | `npm --prefix frontend run typecheck` |
| Production Studio build | `npm --prefix frontend run build` |
| Portable module imports and exports compile and retain their meaning | `python3 testing/offline-build-check.py` |
| Single-file editor matches its source | `python3 scripts/build-offline.py --check` |
| Independent Draft-07 and fixture XML validation, followed by portable editor flows in Chromium | `python3 testing/browser-check.py` |
| Only independent contracts, or only the portable browser flows | `python3 testing/browser-check.py --contracts-only` or `python3 testing/portable-flows.py` |
| Browser matrix against the built Studio, plus offline slide playback and session previews | `npm --prefix testing test` |
| Concurrent responses, content hashes and cache revalidation on the loopback production host | Start `npm run review`, then run `node testing/verify-delivery.mjs` in another terminal |
| Archive inventory and consistency between the built files and selected release sources | `python3 testing/release-check.py` |

The Node tests run the adapter and bundle preparation. The Claude Code CLI validates the marketplace and plugin manifests and runs the native hook suite. Inspect the card in a local Desktop Code session to verify its final presentation. [Session Visuals setup and checks](../claude-code/README.md)

When a renderer change is intentional, regenerate the SVG fixtures with `npm run fixtures`, inspect the differences and rebuild the portable editor with `python3 scripts/build-offline.py`. Use the [screenshot comparison](../quality-assurance/SCREENSHOT_REVIEW.md) for decks reconstructed from supplied images. The [release checklist](../checklists/RELEASE.md) identifies the evidence to collect for a new candidate.
