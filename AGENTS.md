# Agent implementation contract

For **authoring visuals**, follow [the Visual Studio skill](skills/visual-studio/SKILL.md). Start with `node scripts/visual.mjs search <term> --limit 3`. The [CLI and HTTP guide](docs/agent-interface.md) covers file output and the loopback service. The engineering instructions below apply when changing the implementation.

## Goal
Maintain a deterministic JSON-to-native-SVG engine shared by the React/Tailwind studio, offline editor, export CLI and project-scoped Claude Code adapter. Rendering and playback work locally. Model-assisted authoring is optional and happens outside the engine. Keep the reference engine as a testable pure JS core independent of the UI. Do not replace SVG with canvas/HTML for presentation content; PNG is an export only.

## Read and follow
1. Master specification, canonical contracts, token file and layout algorithms.
2. Existing code, reference fixtures, automated tests, browser smoke and review findings.
3. Follow the current release checklist and record the checks performed for each candidate.

## Authority and conflicts
User scope > this file > master specification > canonical schema/registry/tokens > component and layout docs > reference examples > existing implementation. A discrepancy is a defect: fix schema, runtime, docs and tests together; do not silently weaken validation or rewrite fixtures to conceal a regression. The core schema and runtime are authoritative about accepted data; generated artifacts must be synchronized. Preserve v1.0 compatibility unless an explicit version migration is documented. Record design trade-offs and unresolved test failures.

## Coding standards
ES modules, modern JavaScript, pure functions for validation and geometry, JSDoc for new public contracts, descriptive names, small modules, no global mutable presentation state. Each editor controls its own UI and uses the shared session model; render only validated engine output. Tailwind applies semantic class mappings, not user-supplied class strings. SVG uses allowlisted elements, escaped text and attributes, finite numeric coordinates and no scripts, external resources, raw SVG, links, foreignObject or event attributes. Never use eval, new Function, arbitrary dynamic imports or direct DOM insertion of user content. Only audited renderer output enters innerHTML. Do not introduce runtime schema interpreters for unsupported keywords without contract tests. Avoid client secrets and hidden network calls.

## Extension procedure
Add or modify one registry contract; supply example/defaults and pure renderer; update icon allowlist if applicable; update normalization/semantic checks, transcript, component catalog and docs; run sync-contract, fixtures, offline builder; review SVG diffs and add unit and browser tests. Trusted build-time plugins only; no runtime loading of arbitrary user code. Reuse primitives and layout helpers. Never duplicate tokens or schemas across layers without generated sync checks.

## Verification loop
Run `npm run check`; independently validate Draft-07 and XML (`python testing/browser-check.py` with installed dependencies); build and test the React app; perform responsive and accessibility review; inspect reference and newly rendered output on 360/840/1280 px light/dark and extreme content. Test invalid input, export, import, navigation, fallback and keyboard interaction. Review performance and security. Fix all blocking/high findings and rerun checks. Do not claim a check was performed if it was not. Before release attach evidence, version lockfile, dependency audit, browser matrix, known limitations and release notes. Do not skip release gates merely because the reference renderer works.
