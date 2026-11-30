# Reference assets

- **Reference screenshots.** The PNGs in [screenshots/](screenshots/) were supplied as visual references for this project. The [editable scenes](../examples/reference-scenes/) reproduce their layouts. Names, figures and labels in the screenshots belong to the examples.
- **Generated artwork.** The [fixture index](../examples/fixture-index.json) maps each example to its SVG, dimensions, theme and slide. Open an [SVG fixture](../examples/svg/) directly in a browser or vector editor. The [renderer glyphs](../rendering-engine/icons.mjs) and their [allowlist](icons/names.json) define the presentation icons.
- **Typography.** Reference diagrams use a local copy of Inter. Its copyright and SIL Open Font License accompany the font and are included when the renderer embeds it in an export. [Inter license](fonts/INTER-OFL.txt)
- **Studio dependencies.** Every production build includes `third-party-licenses.txt` with the license texts for its bundled JavaScript dependencies, including React and Lucide. Tailwind supplies generated CSS and has a separate notice in the distribution. [Tailwind license](../frontend/public/tailwind-LICENSE.txt)
