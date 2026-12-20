---
name: visual-studio
description: Build, edit and export local Visual Studio interactive HTML dashboards, diagrams, charts and JSON-to-SVG slide decks from data or a brief. Use for Studio components, templates, Visualize aliases, agent CLI and loopback API workflows.
---

Run `node scripts/visual.mjs` from the Studio checkout. Below, `visual` means that command. Use Node 22.12+ and install `npm --prefix frontend ci` once for interactive HTML if dependencies are missing. HTTP-only agents can start with `GET http://127.0.0.1:4780/v1` when the service is running.

1. Choose HTML for interaction or JSON for slides and vector export. Use real data or mark samples. Write a title that states the takeaway.
2. If needed, run `visual search "term" --mode html --limit 3` then `visual get html:metric`. Search also accepts Visualize names. For a whole reference, use `visual search --kind template` and `visual start ID -o draft.json`. Edit the file locally. Load only the fields you need.
3. Write a compact draft. Use the component type without the catalog prefix. Omit generated IDs unless referencing a block or preserving a saved view. The HTML player already renders your title as the main heading.

```json
{"title":"Release checks","blocks":[["metric",{"label":"Passed","value":18}],["progress",{"label":"Suite","value":90}]]}
```

- HTML defaults to `[type,data,title?]` or `[type,children,title?]`. Text and heading accept strings. Give every child of `dashboard`, `tab-group` and `switcher` a title. Generic controls keep their own state. Use a linked component for coordinated data. [Dashboard example](examples/dashboard.json)
- JSON adds `"mode":"json"`. Use `[type,props]` or `[type,children,props?]`. For multiple slides, supply `slides` with a `root` per slide instead of `blocks`. [Slide example](examples/deck.json)

4. Run `visual check draft.json`. Fix the reported path and review warnings. Build with `visual build draft.json -o report.html`. Save editable Studio input with `--format source` or a JSON slide with `--format svg --slide 1 --width 840`. Keep large output in files.
5. Open the result locally when possible. Check data, controls, labels and narrow layouts. Deliver the requested files and mention any unverified behavior. Players and fragments can embed hidden data.

For HTTP requests, output formats and troubleshooting, read [the interface guide](../../docs/agent-interface.md). For specific blocks use `get` before loading longer guides.
