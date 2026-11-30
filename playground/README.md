# Studio and portable playground

Open `offline.html` directly in a browser. For localhost, run `npm run preview` from the project root and open `http://127.0.0.1:4173`. Browser storage and clipboard policies can be stricter on file origins. The React production shell lives in `frontend`, with a Vite build and Tailwind v4. Both use the same pure SVG renderer and browser I/O helpers.

## UX and acceptance
The source editor and live preview sit side by side on wide screens and stack below 900px. The native textarea has syntax highlighting for ordinary-sized sources and falls back to plain text for very large edits. The catalog contains full presentations and individual component examples.

Editing updates the preview after 160 ms. Invalid input preserves the last rendered SVG and displays the validation error. Width can be set to 360, 768, 840 or 1280 px. Narrow screens start with the 360 px layout. Width, theme, aspect and slide selection apply to the preview. A view error leaves the validated document and its slide choices available. Color controls save token overrides into the JSON. Reference comparison displays the selected example's 840 px light baseline. The SVG source and accessible transcript are expandable. Inspect mode accepts a click on the SVG or a keyboard selection in the component picker and displays local bounds.

Import accepts UTF-8 JSON up to 256 KiB. JSON export saves the current editor text. SVG and PNG export use the last rendered preview. PNG rendering scales up to 2×, with a 4096 px side limit and a 16 million pixel canvas cap. Restore draft loads the most recent validated edit from this browser. A pending edit is validated and saved when the browser hides or leaves the page. When another tab saves or clears the shared draft, Restore draft updates and the active editor stays in place. Reset example clears the stored draft and reloads the selected example. Local storage and clipboard access follow browser policy.

## Source and generated artifacts
`app.mjs` wires the DOM controls in `markup.mjs`. It shares the session and catalog modules with the React studio and imports the common interface stylesheet through `style.css`. `shared.mjs` supplies browser helpers. `scripts/build-offline.py` follows the portable entry points' local imports and packages the catalog JSON and desktop light SVGs. The offline page's Content Security Policy allows the hashed script and stylesheet, embedded references and export blobs. The loopback preview serves the playground and its public assets.

Rebuild with `python scripts/build-offline.py` and verify the packaged file with `python scripts/build-offline.py --check`. Run `python testing/portable-flows.py` with Python Playwright and Chromium to test file-origin downloads, drafts, keyboard inspection and the loopback clipboard.
