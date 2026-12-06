---
name: present
description: Create or show a slide deck.
argument-hint: "<brief or JSON path>"
disable-model-invocation: true
---

Use `mcp__session-visuals__show_presentation` for $ARGUMENTS. Load it once with ToolSearch `select:mcp__session-visuals__show_presentation` unless it is already loaded.

To display an existing workspace JSON file unchanged, pass its `presentationPath` directly. The tool validates and renders it locally.

To create or revise a deck, author from the cheat sheet in the tool description. It lists the document shape, every component, the diagram primitives, the limits and three patterns to start from, so no other file needs reading. Open `${CLAUDE_PLUGIN_ROOT}/runtime/vendor/PRESENTATION_AGENT.md` only for a rule the cheat sheet does not cover. A single decision belongs to `show_question` and a status report to `show_progress`. Use session evidence. Submit a saved candidate by path or send `presentationJson` once. The tool reports a failing path, so correct it and call again. Inspect the rendered slides and transcripts at the intended widths using headless browser screenshots and Read when the layout matters. Report a blocked check with its remedy.

For an illustrated brief, draw the subject in editable diagram primitives. Choose a composition for each takeaway, keep a consistent visual style, and set `diagram.props.description` to explain the drawing in the generated transcript. The player provides navigation for multi-slide decks. The worked example is at `${CLAUDE_PLUGIN_ROOT}/runtime/vendor/examples/json/illustrated-architecture.json`.

On success end with the exact returned link. A free-form deck has no inline fragment. Add prose only for a decision or explanation the user requested.
