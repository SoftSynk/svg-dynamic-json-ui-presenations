# Release checklist

Use a fresh copy for each candidate. Record the source revision, the surfaces being released, the commands and environments used, skipped checks and their reasons. The [archived 1.0.1 review](../quality-assurance/REVIEW.md) describes an earlier build.

- [ ] Confirm the release and plugin versions for the surfaces being distributed. Include new runtime modules, templates, fonts and examples in the release inventory. Install the locked frontend and test dependencies and record the dependency audit results.
- [ ] Run `npm run check` and `python3 scripts/build-offline.py --check`. The [testing guide](../testing/README.md) lists the separate type, browser and packaging checks.
- [ ] Type-check and build the React studio. Run the [browser matrix](../testing/browser/README.md) against that build. Review editing and draft recovery, file import/export, playback, geometry, accessibility and timings. Record the tested browser profiles and any skipped pixel comparisons.
- [ ] Run `python3 testing/browser-check.py` for independent Draft-07 and SVG XML validation and real file-origin and loopback editor tests.
- [ ] For changed artwork, inspect the affected slides at their intended sizes and themes. Compare reconstructed artboards to their supplied originals and review changed fixtures or baselines. [Screenshot comparison](../quality-assurance/SCREENSHOT_REVIEW.md)
- [ ] For a Session Visuals release, prepare the plugin and run its strict manifest checks and native hook tests. Open a demo in the supported Desktop Code session to check what the user sees. [Plugin verification](../claude-code/README.md)
- [ ] For distribution, run the [packaging regressions](../testing/release-check.py) with `python3 testing/release-check.py`, package the tested build, and retain the archive, detached checksum and candidate evidence. [Packaging procedure](../deployment/README.md#portable-studio-and-release-archive)
- [ ] For hosted delivery, check the final HTTPS origin with an example, its source reference, clipboard and downloads. Record manual screen-reader, standalone Safari, physical device and target-hardware results or list the remaining work.
