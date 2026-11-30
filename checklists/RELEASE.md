# Release checklist

- [ ] Dependencies installed from trusted registry, lockfile committed and audit reviewed.
- [ ] React production build and local preview pass.
- [ ] `npm run check` passes after changes; generated contracts and fixture index match.
- [ ] Independent Draft-07 and XML checks pass.
- [ ] Every component and every example reviewed on mobile/desktop light/dark.
- [ ] Stress long text, narrow nested layouts, graphs/charts, malformed data.
- [ ] Browser end-to-end: input, invalid recovery, theme, slide, aspect, token edits, reference, inspector, JSON/SVG/PNG import/export, draft and reset.
- [ ] Chrome/Edge, Firefox, Safari and mobile browsers verified; no unresolved high-severity issues.
- [ ] Keyboard, focus, contrast, screen-reader transcript and 200% zoom tested.
- [ ] Performance budget and resource limits measured on target devices.
- [ ] No hidden network requests, remote assets, untrusted markup or code evaluation.
- [ ] Reference SVG and offline build regenerated; inspect diffs and package checksums.
- [ ] Documentation, known limitations, release notes and verification evidence updated.
