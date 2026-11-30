# Visual Studio 1.0.0 release checklist

- [x] Install pinned frontend and QA dependencies, review the dependency audit and include the lockfiles.
- [x] Build the React production artifact and smoke-test it locally at a subpath with the deployment CSP.
- [x] Pass runtime, generated-contract, Draft-07 and independent SVG XML checks.
- [x] Exercise all catalog slides and components at 360, 840 and 1280 px in light and dark. Review visual baselines and check rendered bounds and label overlap.
- [x] Stress long text, nested layouts, graphs, charts, malformed input and resource limits.
- [x] Test editing, invalid recovery, theme, slide, aspect, overrides, reference, inspection, copy, real downloads, import and draft restore.
- [x] Exercise keyboard focus, the transcript in the browser accessibility tree, axe checks and reflow at 200% root text size.
- [x] Measure ordinary and stress interaction timings on the test host and with CPU throttling.
- [x] Regenerate the portable bundle, check restricted assets and compare all supplied reference SVGs.
- [x] Prepare static build, versioned source archive, checksums, release notes and verification evidence.
- [ ] Complete a manual screen-reader session and verify standalone Safari and physical iOS and Android devices.
- [ ] Measure on target low-end hardware and smoke-test the selected public HTTPS origin.

See the [release review](../quality-assurance/REVIEW.md) for exact browser coverage, test results and deployment status.
