# Browser verification

Run from the repository root with Node 22.12 or newer.

```sh
npm ci --prefix frontend
npm --prefix frontend run build
npm ci --prefix testing
npm --prefix testing exec -- playwright install chromium firefox webkit
npm --prefix testing test
```

The test server mounts the built app at `http://127.0.0.1:4178/studio/` with the documented CSP and static security headers. The matrix covers Chromium, Firefox, WebKit, and the Chromium and WebKit touch profiles. Set `STUDIO_TEST_PORT` if the port is occupied. Set `STUDIO_TEST_CHANNELS=chrome,msedge` to add installed branded browsers. `STUDIO_EDGE_EXECUTABLE` optionally points to a different local Edge executable. Reports and failure traces are written to `testing/test-results/` unless `STUDIO_TEST_ARTIFACTS` specifies another location.

The visual tests compare eight reviewed PNG baselines on macOS Apple Silicon using Chromium from the pinned Playwright release. Six artwork baselines capture the studio's rendered SVG at its intrinsic dimensions in an isolated page. Two baselines capture the full studio at desktop and narrow viewports. Changes beyond the per-pixel threshold of 0.15 and a maximum changed-pixel ratio of 0.003 fail. To review intended changes, use the following command, then inspect the changed images.

```sh
npm --prefix testing test -- --project=chromium --update-snapshots=changed visual.spec.mjs
```

Set `STUDIO_CAPTURE_CATALOG=1` when running `fixtures.spec.mjs` to capture six contact sheets alongside the 228-case SVG geometry check. The viewport matrix covers all catalog slides and component fixtures at 360, 840, and 1280 px in both themes. The geometry check uses actual browser SVG bounds and tests for meaningful intersections of text boxes.

The performance test records input-to-render-frame p50 and p95 for ordinary edits and a 200-node document with a 100-point chart, long text, and a graph fallback. It measures the local host at its normal speed and with Chromium's 4× CPU slowdown. A retention check changes the layout of a 200-component slide 60 times with inspection enabled and compares DOM nodes and event listeners after garbage collection. It also verifies that a tall PNG is bounded and that a 201-node document fails without replacing the last valid preview.

Screen-reader and physical device checks require actual assistive technology and devices. The automated suite checks the accessibility tree and transcript, keyboard use, WCAG rules with axe, and narrow-layout reflow at 200% root text size.

Run the independent Draft-07 and XML checks with the pinned Python dependencies. The historical in-memory Chromium checks also run unless you specify `--contracts-only`. You can set `CHROMIUM_PATH` to use a particular compatible local binary.

```sh
python -m pip install -r testing/requirements.txt
python -m playwright install chromium
python testing/browser-check.py
```
