# Session Visuals

Three tools show work in the Claude Code Desktop transcript. Each is loaded on demand: a short note in the session prompt names them, so a session finds them without a slash command.

| Tool | Use it for |
| --- | --- |
| `show_question` | One decision: question, context, options with a recommended one first, why, and an optional sketch of 1 to 3 panels of mock rows. |
| `show_progress` | A status card: outcome, summary, items with a status and evidence, next action. |
| `show_presentation` | Anything else, from a saved workspace JSON file or a deck written from the cheat sheet in the tool description. |

`show_question` and `show_progress` take `inline: true`. The result then carries a ready-to-use HTML fragment for an inline widget tool such as `show_widget`: the fragment follows the host widget rules and its option buttons answer through `sendPrompt`. Without such a tool, end the reply with the returned link.

Slash commands: `/session-visuals:question`, `/session-visuals:progress`, `/session-visuals:present <brief>`, `/presentation-demo` and `/presentation-open <workspace JSON path>`. The last two run locally without a model turn.

Use Claude Code 2.1.330 or later and Node.js 22.12 or later for the documented setup. After updating the plugin, run `/reload-plugins` or start a new session. Files are saved under `.claude/presentations/` in the active project. The preview link opens the reading view. Choose **Present** to play a multi-slide deck offline.
