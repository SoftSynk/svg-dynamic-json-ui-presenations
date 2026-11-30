# Design language and tokens

The desired language is compact, editorial, neutral and readable. Reference is the visual discussion in the conversation: outlined cards, compact type, restrained semantic colors, simple connectors, parallel columns, light borders and muted captions. Do not add decorative gradients, giant headings, random colors, imagery or gratuitous shadows. The actual canonical values live in `tokens.json`.

| Token | Baseline |
|---|---|
| Canvas / surface / border | white / #f5f5f5 / #dedede; dark equivalents in tokens.json |
| Primary / muted | #171717 / #626262; dark #fafafa / #b5b5b5 |
| Semantic | success, warning, danger, info; all text against canvas/surface must achieve 4.5:1 |
| Font | Arial, sans-serif; mono for code/tree; no remote font loading |
| Type sizes | title 26, section 20, card/body 15, caption 13, small 12, metric and hero 32 |
| Line height | 1.45; explicit SVG baseline per line |
| Spacing | compact 8, normal 12, loose 24; page 24 desktop / 16 mobile; card 16 |
| Radius | card 12, container 16, small 6; 1px borders, no shadow |
| Icons | original 24×24 outline paths, 1.75 stroke, 16/20/24/32 semantic sizes |
| Breakpoints | column minimum 220; width 320–1440; table row labels reflow below 420 or 96px/column |

## Anatomy
Card = optional icon, concise title, optional muted description, child composition, border/padding. Metric = label, large value, optional change. Section = heading, optional description, children. Diagram node = centered card + orthogonal edge. Tables use restrained header fill and separators; mobile rows become labeled key-value panels. Charts use zero baseline for bars, concise axes, visible legends, values in accessible transcript. Six palette colors; pie max six categories. Callout tone changes outline/title, never large color fill. Status badges should be rare and meaningful.

## Composition rules
Choose a single focal point; one idea per card. Content left aligned unless a centered flow node or hero warrants it. Group by meaning, not visual decoration. Prefer max 2–3 columns for prose and 3–4 for short metrics. Use `section` and `stack` for reading order. Use graph `flow` for semantic relationships rather than using arrows as decoration. Keep captions compact; do not place huge unwrapped strings inside tiny cards. Responsive reflow must preserve all information; no truncation by default. Long tokens break at characters. SVG natural height grows; aspect is minimum height only.

## Themes and accessibility
Document theme defaults to light. Optional per-document overrides allow only nine six-digit hex colors, checked against effective canvas and surface. For theme switching with custom palettes, choose overrides compatible with both themes or remove them. Chart palette fixed per theme. Color is never the sole encoding: labels, values, legend and text transcript communicate meaning. All icons are decorative; title/description and transcript carry information. Editor controls are native semantic HTML with visible keyboard focus and labels. Use reduced-motion preference; no automatic motion in presentation. The baseline uses conservative text measurement; line shaping and glyph fallback differ by platform, so validate supported language content before release. See QA for remaining accessibility verification.
