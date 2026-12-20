# Session Visuals for Claude Code

Show a decision question, a progress card or an editable presentation in a local Claude Code Desktop chat. The opening slide appears in the conversation. **Open presentation** opens the full deck, its text transcripts, and the original JSON.

![Example presentation comparing two ratings and reviews layouts and recommending the summary-first option](assets/presentation-example.png)

## Install

Use Claude Code **2.1.330 or later** and **Node.js 22.12 or later**. Enter `/status` in the Desktop Code tab to check its runtime. Use a compatible `claude` CLI to install the plugin.

1. Clone the repository and prepare the bundled renderer. If you already have a clone, run the last command from its root.

   ```sh
   git clone https://github.com/softsynk/svg-dynamic-json-ui-presenations.git
   cd svg-dynamic-json-ui-presenations
   npm --prefix claude-code run prepare:plugin
   ```

2. From the clone's root, install Session Visuals for this workspace.

   ```sh
   claude plugin marketplace add "$PWD/claude-code" --scope local
   claude plugin install session-visuals@visual-presentation-local --scope local --config "nodePath=$(command -v node)"
   ```

   For another workspace, run both commands from that workspace and replace `$PWD/claude-code` with the absolute path to the clone’s `claude-code` directory. Keep the clone available while the plugin is installed. If Desktop cannot locate Node, set the plugin’s **Node executable** to its absolute path. [Claude Code plugin installation](https://code.claude.com/docs/en/plugins/install)

3. Open the same workspace in a fresh local Desktop Code session or run `/reload-plugins` in an existing session (required after any update, or the tools and skills stay as they were). Run `/presentation-demo` to display the built-in example without a model call.

## Commands

| Command | When to use it |
| --- | --- |
| `/session-visuals:question Which layout should ship?` | Ask one decision as an options card: context, a recommended option first, alternatives, why, and an optional sketch of 1 to 3 panels. |
| `/session-visuals:progress` | Summarize this session’s outcome, next action, blockers, and evidence. Append a focus such as `tests and rollout`. |
| `/presentation-open examples/json/deck.json` | Display an existing workspace deck. This example path works from the repository root. Rendering runs locally without a model call. |
| `/session-visuals:present Explain the request lifecycle` | Generate a new presentation from a brief and the available session evidence. |

The commands are optional. The plugin adds a short note to each session prompt that names its three tools, `show_question`, `show_progress` and `show_presentation`, so a session can use them unprompted. A tool loads through ToolSearch before its first call. The `show_presentation` description carries `AUTHORING_CHEATSHEET.md`, so writing a free-form deck needs no file reads.

`show_question` and `show_progress` accept `inline: true`. The result includes a one-line HTML fragment before the link. Pass the fragment unchanged to a host widget tool such as `show_widget` to display the card in chat. A question card's option buttons answer through `sendPrompt`. Without a widget tool, end the reply with the returned link.

Minimal `show_question` input:

```json
{"question":"Which sort order should the list open with?","options":[{"label":"Due date first","description":"Shows what needs attention next.","recommended":true},{"label":"Newest first","description":"No change."}],"why":"It answers what people ask first.","inline":true}
```

Progress and presentation generation use the current Claude session. The renderer lays out, validates, and saves the visual locally. The progress tool requires an evidence reference for each item reported as done. Large slides get a compact opening preview in chat.

## Files and updates

Each artifact has its own directory under `.claude/presentations/` in the active workspace. Open `preview.html` offline and choose **Present** for a multi-slide deck. Previous, Next and the arrow keys move between slides. Escape returns to reading. The preview includes each slide’s transcript and the editable source download. You can also import `presentation.json` into the [local presentation editor](https://presentation.test/?mode=json) or the [public hosted editor](https://softsynk.github.io/svg-dynamic-json-ui-presenations/).

Restoring a card in an older chat checks its saved files against the current renderer. If a renderer update changes the preview, open the saved HTML from the original chat or run `/presentation-open` with the path to its saved `presentation.json` to create a fresh card.

After updating the clone, rerun `npm --prefix claude-code run prepare:plugin` from its root, then start a new Code session or run `/reload-plugins`. Run `npm --prefix claude-code run check:bundle` to verify source parity. Adapter and packaging tests run with `npm --prefix claude-code test`. [Plugin loading](https://code.claude.com/docs/en/plugins/loading#in-place-and-copied-plugins)

To verify the native plugin with the Desktop-compatible Claude Code CLI, run these commands from the repository root.

```sh
claude plugin validate --strict claude-code
claude plugin validate --strict claude-code/plugin
claude plugin test claude-code/plugin
```
