# Design language and tokens

The design uses outlined cards, compact type, restrained semantic color, simple connectors, parallel columns and muted captions. [`tokens.json`](tokens.json) defines presentation colors, SVG typography, spacing and geometry. [`studio.css`](studio.css) provides the shared workspace roles and controls for React and the offline editor. The workspace theme and presentation theme can be set independently.

| Token | Baseline |
|---|---|
| Canvas / surface / border | white / #f5f5f5 / #dedede; dark equivalents in tokens.json |
| Primary / muted | #171717 / #626262; dark #fafafa / #b5b5b5 |
| Semantic | success, warning, danger, info; all text against canvas/surface must achieve 4.5:1 |
| Font | Arial or sans-serif for responsive components, monospace for code and trees. Authored diagrams can select system, mono or bundled Inter. |
| Type sizes | document title 26–30, section 20, card heading 16, body 15, caption 13, small 12, metric 32, hero 34 |
| Type weights | Regular body text at 400, supporting labels and emphasis typically at 600, headings and primary values typically at 700 |
| Line height | 1.45; explicit SVG baseline per line |
| Spacing | compact 8, normal 12, loose 24; page 24 desktop / 16 mobile; card 16 |
| Radius | Card token 12, container 16, small 6. Standard panels use the container radius and a 1 px border with flat surfaces. Badges and progress tracks use rounded ends. |
| Icons | original 24×24 outline paths, 1.75 stroke, 16/20/24/32 semantic sizes |
| Breakpoints | 220 px preferred column minimum, explicit canvas widths 320–1440 px. Original size uses the width of a full-bleed diagram. Tables reflow below 420 px or 96 px per column. |

## Studio interface

Use the shared canvas, surface, border, text, muted and semantic color roles before adding a color. The `--ui-*` scale defines system and monospace type, control heights, panel spacing and radii. Both shells share button states, label styles and visible focus. The [React shell](../frontend/src/styles.css) sets a neutral palette with an emphasis on near-white surfaces and charcoal text in light mode. It reverses those roles in dark mode and preserves semantic colors for status and focus.

The library groups components and reference templates by format. Keep navigation and controls neutral so the artwork leads. Use the same thumbnail colors for each category on the home page and in the editor picker. Grid and list views share their order, labels and preview actions. Inside a preview, keep copy and open actions visible and put source details behind the Block JSON disclosure. On small screens put actions above the artwork.

The React header groups navigation, workspace format and utilities. Keep the main export and common canvas controls visible. Place appearance settings and secondary exports in the View and More exports popovers. Show slide navigation for decks with multiple slides. Preview and Source become switchable panes as space narrows.

Interface typography uses system fonts. The source editor uses monospace type and the preview places the artboard on a faint dot grid with a paper edge. Authored diagram fonts remain available for reference slides and SVG export. Update the shared stylesheet for patterns used in both shells. Keep artboard changes in the SVG renderer or example JSON. The editable artwork color keys come from the document schema and the contract check verifies that each supported theme supplies them.

## Interactive HTML

The preview and standalone playback use the same interactive runtime styles for color roles, typography, control states and keyboard focus. Keep styles specific to a block in its renderer family. In the Library, **Components** shows individual reusable blocks with visual previews. **Templates** shows complete reference examples composed from those blocks. Build custom interactive pages from the same component library. [Runtime styles](../frontend/interactive/runtime.css) · [Interactive Studio guide](../docs/interactive-studio.md)

## Anatomy
Card = optional icon, concise title, optional muted description, child composition, border/padding. Metric = label, large value, optional change. Section = heading, optional description, children. Compact flow diagrams use centered cards and orthogonal edges. The fixed-coordinate `diagram` component accepts authored paths, shapes and text. Tables use restrained header fill and separators. Mobile rows become labeled key-value panels. Charts use a zero baseline for bars, concise axes, visible legends and values in the accessible transcript. The chart palette has six colors, and pie charts support up to six categories. Toned cards, callouts and badges use soft tints over the canvas. If the displayed text would fall below 4.5:1, the renderer reduces the tint or falls back to the canvas. Use status badges sparingly where they convey meaningful state.

## Composition rules
Choose a single focal point; one idea per card. Content left aligned unless a centered flow node or hero warrants it. Group by meaning, not visual decoration. Prefer max 2–3 columns for prose and 3–4 for short metrics. Use `section` and `stack` for reading order. Use graph `flow` for semantic relationships rather than using arrows as decoration. Keep captions compact; do not place huge unwrapped strings inside tiny cards. Responsive reflow must preserve all information; no truncation by default. Long tokens break at characters. SVG natural height grows; aspect is minimum height only.

## Themes and accessibility
Document theme defaults to light. Documents can override nine palette roles with six-digit hex colors. The runtime checks text, muted, success, warning, danger and info against both the effective canvas and surface. Authors verify contrast for explicit colors inside diagrams. One `tokens` object applies to every preview theme. The token pickers edit it and show the document theme’s default for each role without an override, even while another theme is previewed. An override of a contrast-checked role chosen for one theme usually fails in the other, and the studio then reports an error and keeps the last valid preview. Set the preview theme to Default to return to the document theme. To support both themes, remove the failing overrides or override enough roles to pass as a complete palette. Chart palette fixed per theme. Color is never the sole encoding: labels, values, legend and text transcript communicate meaning. All icons are decorative; title/description and transcript carry information. Editor controls are native semantic HTML with visible keyboard focus and labels. Use reduced-motion preference; no automatic motion in presentation. The baseline uses conservative text measurement; line shaping and glyph fallback differ by platform, so validate supported language content before release. See QA for remaining accessibility verification.
