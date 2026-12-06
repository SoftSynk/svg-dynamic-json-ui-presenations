# Design language and tokens

The design uses outlined cards, compact type, restrained semantic color, simple connectors, parallel columns and muted captions. [`tokens.json`](tokens.json) owns presentation colors, SVG typography, spacing and geometry. [`studio.css`](studio.css) owns the workspace palette, typography, spacing, control and panel styling. The workspace theme and the presentation theme can be set independently.

| Token | Baseline |
|---|---|
| Canvas / surface / border | white / #f5f5f5 / #dedede; dark equivalents in tokens.json |
| Primary / muted | #171717 / #626262; dark #fafafa / #b5b5b5 |
| Semantic | success, warning, danger, info; all text against canvas/surface must achieve 4.5:1 |
| Font | Arial or sans-serif for responsive components, monospace for code and trees. Authored diagrams can select system, mono or bundled Inter. |
| Type sizes | title 26, section 20, card/body 15, caption 13, small 12, metric and hero 32 |
| Line height | 1.45; explicit SVG baseline per line |
| Spacing | compact 8, normal 12, loose 24; page 24 desktop / 16 mobile; card 16 |
| Radius | card 12, container 16, small 6; 1px borders, no shadow |
| Icons | original 24×24 outline paths, 1.75 stroke, 16/20/24/32 semantic sizes |
| Breakpoints | 220 px preferred column minimum, explicit canvas widths 320–1440 px. Original size uses the width of a full-bleed diagram. Tables reflow below 420 px or 96 px per column. |

## Studio interface

Use the shared canvas, surface, border, text, muted and semantic color roles before adding a color. The `--ui-*` scale defines system and mono type, control heights, panel spacing and radii. Both shells share the button states, primary action treatment, label styles, workspace width and visible focus treatment. Each shell handles its own markup and responsive layout. As space narrows, the preview and source editor become switchable panes.

Panel headings and the studio wordmark use the local display stack. Controls use the system sans-serif stack. The editor pairs a 13.5 px monospace face with a 1.625 line height, and canvas dimensions use compact tabular figures. The preview uses a dot grid and paper edge to separate artboard content from the controls. Interface typography uses local fonts and keeps the authored diagram font available for reference slides and SVG export.

Update the shared stylesheet for patterns used in both shells. Keep artboard changes in the SVG renderer or example JSON. The editable artwork color keys come from the document schema and the contract check verifies that each supported theme supplies them.

## Anatomy
Card = optional icon, concise title, optional muted description, child composition, border/padding. Metric = label, large value, optional change. Section = heading, optional description, children. Compact flow diagrams use centered cards and orthogonal edges. The fixed-coordinate `diagram` component accepts authored paths, shapes and text. Tables use restrained header fill and separators; mobile rows become labeled key-value panels. Charts use zero baseline for bars, concise axes, visible legends, values in accessible transcript. Six palette colors; pie max six categories. Callout tone changes outline/title, never large color fill. Status badges should be rare and meaningful.

## Composition rules
Choose a single focal point; one idea per card. Content left aligned unless a centered flow node or hero warrants it. Group by meaning, not visual decoration. Prefer max 2–3 columns for prose and 3–4 for short metrics. Use `section` and `stack` for reading order. Use graph `flow` for semantic relationships rather than using arrows as decoration. Keep captions compact; do not place huge unwrapped strings inside tiny cards. Responsive reflow must preserve all information; no truncation by default. Long tokens break at characters. SVG natural height grows; aspect is minimum height only.

## Themes and accessibility
Document theme defaults to light. Documents can override nine palette roles with six-digit hex colors. The runtime checks text, muted, success, warning, danger and info against both the effective canvas and surface. Authors verify contrast for explicit colors inside diagrams. For theme switching with custom palettes, choose overrides compatible with both themes or remove them. Chart palette fixed per theme. Color is never the sole encoding: labels, values, legend and text transcript communicate meaning. All icons are decorative; title/description and transcript carry information. Editor controls are native semantic HTML with visible keyboard focus and labels. Use reduced-motion preference; no automatic motion in presentation. The baseline uses conservative text measurement; line shaping and glyph fallback differ by platform, so validate supported language content before release. See QA for remaining accessibility verification.
