# Verification strategy

## Commands
- Root `npm run check`: canonical/generated contract parity and Node tests, no install.
- `npm run fixtures`: deterministic reference generation. Review diffs before updating expected outputs.
- `python scripts/build-offline.py`: regenerate portable studio (stdlib only).
- `python testing/browser-check.py`: independent JSON Schema + XML validation and offline Chromium smoke + export encoding tests. Requires Python playwright/jsonschema and Chromium; set `CHROMIUM_PATH` appropriately for your host. Blob bytes are intercepted; actual browser download UI remains a manual gate.
- `cd frontend && npm install && npm run build`: production shell release gate; install permitted dependencies and commit lockfile.

## Test matrix
| Layer | Test cases |
|---|---|
| Schema | valid examples; unknown type/fields, missing required keys, invalid enum/version |
| Semantics | IDs, pointers, reserved keys, contrast, array shape, pie total, tree/flow cycles/missing endpoint |
| Limits | oversized raw JSON, deep nesting, nonfinite values, invalid Unicode, narrow containers, tall content |
| Layout | desktop/mobile/dark, multiple slides, min aspect, 0 and negative chart values, nested composition, long labels |
| Security | hostile strings/code inert, XML allowlist, no href/event/foreignObject, no evaluation |
| Runtime | deterministic SVG equality, binding update preserves input, transcript, valid last preview |
| Browser | live editor, format/import/export, slide/width/theme/aspect, tokens, reference, inspect, draft/reset, keyboard |
| Visual | independent XML parsing; actual SVG rendering; screenshots at 360/840/1280; compare reviewed baselines |
| Accessibility | native labels/focus, screen reader text transcript, contrast, no color-only encoding, zoom, keyboard |
| Deployment | build, static subpath assets, no network for offline, CSP, browser console, clean install |

### Performance goals
Ordinary example warm p95 target <50ms on a modern desktop; hard Node test p95 <500ms; editor responds within 250ms including debounce under normal input. Test worst-case 200 nodes/100-point charts on target low-end devices. PNG cap 16M pixels and each side ≤4096. Collect memory/time traces in Chrome DevTools. Actual host timings are descriptive, not guarantees. Cross-browser verify latest stable Chrome/Edge, Firefox and Safari, including iOS Safari and Android Chrome. Add image regression snapshots with pinned browser/font environment; SVG byte fixtures are not pixel goldens. Browser-based screenshots and checks included are preliminary, not full compatibility/accessibility certification.
