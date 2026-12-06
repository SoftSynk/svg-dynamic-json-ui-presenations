---
name: question
description: Ask one decision as a visual options card.
argument-hint: "[decision or topic]"
disable-model-invocation: true
---

Ask the owner one decision about $ARGUMENTS, or the next open decision in this session. One question per turn. Do not plan, build or ask a second question until the owner answers.

Load the tool once with ToolSearch `select:mcp__session-visuals__show_question`, then call it once. Fields:

- `question`: a descriptive question, in plain English and sentence case.
- `context` (optional): what the owner needs to know to decide.
- `options`: 2 to 4 with a `label` and a `description` of what happens if chosen. The recommended one moves first, so mark it with `recommended: true` or list it first. The others show as Alternative.
- `why`: 1 or 2 sentences on why the recommended option is best.
- `progress` (optional): for example "Question 3 of 12".
- `sketch` (optional): when the choice is visual, 1 to 3 labelled panels such as Today and Proposed, each a few mock rows (heading, text, pill, button, note). Show the real thing being decided, in the project's own words, and mark the problem or the change with a toned note or pill. Use a placeholder only where the real text is unknown or private.

Show it. With a host widget tool such as `show_widget`, pass `inline: true`, load that tool's guidance once, and show the returned fragment through it unchanged. In chat write the question in bold, then Context, then Recommended and Alternative with one line each, then Why recommended. Without a widget tool, end the reply with the exact returned link and the same chat text.

Correct invalid input or report the cause. When the owner answers, restate the decision in one line and continue.
