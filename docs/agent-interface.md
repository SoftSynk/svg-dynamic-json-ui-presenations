# Studio for AI agents

Start with the [portable skill](../skills/visual-studio/SKILL.md). Codex can discover it under `.agents/skills` in this checkout. Claude Code can use `/visual-studio` in the project. Any command-line agent can run the same interface. No model credentials or global install are needed.

For editorial work, copy the [article visualization prompt](article-visualizations-prompt.md) and supply the article and target project.

## Build a file

Run from the repository root with Node 22.12 or later. Install `npm --prefix frontend ci` once for HTML. Catalog search, JSON presentations and SVG exports only need Node. Use `node scripts/visual.mjs help` for a short machine-readable summary. `npm run -s visual --` is an equivalent prefix.

```sh
node scripts/visual.mjs search "waterfall" --limit 3
node scripts/visual.mjs get html:worklist
node scripts/visual.mjs start html:composition -o draft.json
# Replace sample data and text locally, then check and export.
node scripts/visual.mjs check draft.json
node scripts/visual.mjs build draft.json -o report.html
node scripts/visual.mjs build draft.json --format source -o editable.html
```

Build directly from stdin when the input is small.

```sh
node scripts/visual.mjs build -o launch.html <<'JSON'
{"title":"Launch readiness","blocks":[
  ["grid",[["metric",{"label":"Checks passed","value":"18 of 20"}],["progress",{"label":"Complete","value":90}]]],
  ["callout",{"tone":"warning","text":"The billing and checkout tests still need review."}]
]}
JSON
```

### Discover only what you need

| Operation | Behavior |
| --- | --- |
| `search [terms]` | Matches all words, including [Visualize names](interactive-catalog.md#visualize-111-names). Exact names rank first. Filter with `--mode html\|json` and `--kind component\|template`. Use `--limit` from 1 to 50, default 8. Pass the returned `next` as `--offset`. |
| `get ID` | Returns the example for one block or template. Over 1,800 example bytes, returns an outline. Request `--full` for the entire example. |
| `start ID -o file.json` | Saves a complete authoring document, including a wrapper for a single component. Use this for large samples and local transformations. |
| `check [file]` | Validates a draft, native v1 deck, editable Studio HTML section or recognized Studio inline export. Deck checks also exercise the responsive player layouts. Read any warnings about unused fields. |
| `build [file] -o path` | Validates and exports. The format controls the bytes, independent of the file extension. |

IDs include the format, such as `html:dashboard` and `json:dashboard`. Use `json:comparison` for the block or `json:template-comparison` for the presentation. In a custom visual, use the block's bare type. Templates are whole documents.

`check` and `build` accept stdin when the file is omitted or `-`. `start` and `build` print a small JSON receipt for file outputs. Use `-o -` to stream the content into another command. Errors go to stderr as JSON with a nonzero exit. A file is only published after a complete write. Replacing an existing path takes `--force`. When a file path is supplied as input, even `--force` refuses an output that points to the same file through a symbolic or hard link.

## Pick a document shape

Use concrete values from the brief. Treat sample data as illustrative. The renderer expands compact tuples, fills omitted IDs and passes the resulting document to the existing validators. You can mix tuples with ordinary Studio objects. Use explicit, unique IDs when links or saved state depend on them. Generated IDs depend on tree order.

| | Interactive HTML | Presentation JSON |
| --- | --- | --- |
| Draft | `{"title":"…","blocks":[…]}` | `{"mode":"json","title":"…","blocks":[…]}` |
| Leaf | `[type,data,title?]` or `{id?,type,data,title?}` | `[type,props]` or `{id?,type,props}` |
| Container | `[type,children,title?]` | `[type,children,props?]` |
| Layout | Use a titled child for each dashboard card or tab. Text and heading accept strings. | Multiple top-level blocks form a stack. For multiple slides replace `blocks` with `slides` containing one `root` per slide. |
| Examples | [Editable dashboard and tabs](../skills/visual-studio/examples/dashboard.json) | [Chart and metric slides](../skills/visual-studio/examples/deck.json) |

A native presentation with `"version":"1.0"` selects JSON automatically. HTML controls keep their state locally. For linked filters and charts choose an existing coordinated block such as `linked-dashboard`. See [custom fields and composition limits](interactive-studio.md#composition-data) or [JSON component contracts](../components/CATALOG.md). For a specific JSON schema run `node scripts/author-context.mjs chart`. Use the [presentation guide](../PRESENTATION_AGENT.md) for complex diagram layouts.

### Output formats

| `--format` | HTML input | Presentation input |
| --- | --- | --- |
| `html` (default) | Self-contained interactive player | Offline deck player |
| `source` | Editable section for Studio | Editable native JSON |
| `inline` | Interactive fragment for compatible hosts | Unsupported |
| `svg` | Unsupported | One slide, `--slide 1` by default. `--width 840` by default, range 320–1440 px. |

Keep the draft or source for future editing. Player HTML is a viewing artifact. Builds include **all supplied data**, including rows outside the initial view. Omit private data before building a file to share. For the separate seven-day Request volume export, see [selected data](interactive-studio.md#choose-an-export).

## Use HTTP from any language

Run `node scripts/visual.mjs serve` or `npm run -s visual:serve`. The service prints the API URL. Override the port with `--port 4800`, or use `--port 0` to choose an available port. Stop with Ctrl+C. Restart after changing renderer code to refresh the cached runtime. The service runs independently of the [browser Studio](https://presentation.test/).

```sh
base=http://127.0.0.1:4780/v1
curl -fsS "$base/search?q=metric&limit=2"
curl -fsS "$base/start?id=json:dashboard" -o deck.json
curl -fsS -H 'Content-Type: application/json' --data-binary @deck.json "$base/check"
curl -fsS -H 'Content-Type: application/json' --data-binary @deck.json "$base/build?format=svg&slide=1&width=840" -o slide.svg
```

| Endpoint | Input and result |
| --- | --- |
| `GET /v1` and `GET /v1/openapi.json` | Short guide and OpenAPI 3.1 document with the bound server address |
| `GET /v1/search` | Optional `q`, `mode`, `kind`, `limit`, `offset`. Returns `total`, `items`, and `next` when more remain. |
| `GET /v1/get?id=html:metric` | A single result. Add `&full=true` for larger examples. |
| `GET /v1/start?id=html:worklist` | A JSON draft ready to edit or post |
| `POST /v1/check` | The document itself as `application/json` or an editable section as `text/html`. Returns compact JSON. |
| `POST /v1/build` | Same body. Query parameters match `format`, `slide` and `width`. Returns raw file bytes. When `X-Studio-Warning-Count` is present use `check` for details. |

Check HTTP status before writing a result. Errors include `{"ok":false,"error":"…"}` and sometimes a field path. Correct the reported field, then check again. Requests use UTF-8 with a 1,000,000-byte limit. Expanded HTML sections must fit that limit, and inline output must be smaller. JSON presentations have a 262,144-byte limit. Split oversized visuals or reduce the data.

The service binds to IPv4 loopback and has no login. Any process on the same machine can submit work. It rejects browser-originated requests carrying an Origin header, accepts no arbitrary paths, and stores no drafts. Use a local HTTP client. Keep it off shared networks. The CLI controls local file output.

## Verify changes

Run `npm run test:agent` after installing the frontend dependencies. The suite is also part of the interactive CI tests. Review an exported file at narrow and wide widths, check whether the data and labels match the brief, and exercise the intended controls. A successful check confirms the contract and cannot judge the story or visual fit.
