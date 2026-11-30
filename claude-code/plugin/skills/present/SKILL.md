---
name: present
description: Create or show a slide deck.
argument-hint: "<brief or JSON path>"
disable-model-invocation: true
---

Use `mcp__session-visuals__show_presentation` for $ARGUMENTS.

To display an existing workspace JSON file unchanged, pass its `presentationPath` directly. The tool validates and renders it locally.

To create or revise a deck, follow `${CLAUDE_PLUGIN_ROOT}/runtime/vendor/PRESENTATION_AGENT.md` from its directory. Use session evidence. Submit a saved candidate by path or send `presentationJson` once. Inspect the rendered slides and transcripts at the intended widths using Desktop Browser or local browser screenshots and Read. Correct failures or report the blocked check and remedy.

On success end with the exact returned link. Add prose only for a decision or explanation the user requested.
