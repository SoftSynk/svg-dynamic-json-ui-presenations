# Session Visuals for Claude Code

Show a progress card or an editable presentation in a local Claude Code Desktop chat. The opening slide appears in the conversation. **Open presentation** opens the full deck, its text transcripts, and the original JSON.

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

3. Open the same workspace in a fresh local Desktop Code session or run `/reload-plugins` in an existing session. Run `/presentation-demo` to display the built-in example without a model call.

## Commands

| Command | When to use it |
| --- | --- |
| `/session-visuals:progress` | Summarize this session’s outcome, next action, blockers, and evidence. Append a focus such as `tests and rollout`. |
| `/presentation-open examples/json/deck.json` | Display an existing workspace deck. This example path works from the repository root. Rendering runs locally without a model call. |
| `/session-visuals:present Explain the request lifecycle` | Generate a new presentation from a brief and the available session evidence. |

Progress and presentation generation use the current Claude session. The renderer lays out, validates, and saves the visual locally. The progress tool requires an evidence reference for each item reported as done. Large slides get a compact opening preview in chat.

## Files and updates

Each artifact has its own directory under `.claude/presentations/` in the active workspace. Open `preview.html` offline or reuse `presentation.json` in the [studio](https://softsynk.github.io/svg-dynamic-json-ui-presenations/). Restoring a card in an older chat checks its saved files against the current renderer. If that check fails, open the saved HTML or render the JSON again.

After updating the clone, rerun `npm --prefix claude-code run prepare:plugin` from its root, then start a new Code session or run `/reload-plugins`. Run `npm --prefix claude-code run check:bundle` to verify source parity. Adapter and packaging tests run with `npm --prefix claude-code test`. [Plugin loading](https://code.claude.com/docs/en/plugins/loading#in-place-and-copied-plugins)

To verify the native plugin with the Desktop-compatible Claude Code CLI, run these commands from the repository root.

```sh
claude plugin validate --strict claude-code
claude plugin validate --strict claude-code/plugin
claude plugin test claude-code/plugin
```
