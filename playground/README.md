# Studio and portable playground

Open `offline.html` directly in a browser. For localhost, run `npm run preview` from the project root and open `http://127.0.0.1:4173`. Browser storage and clipboard policies can be stricter on file origins. The React production shell lives in `frontend`, with a Vite build and Tailwind v4. Both use the same pure SVG renderer and browser I/O helpers.

## UX and acceptance
The source editor and live preview sit side by side on wide screens. When space is limited, **Editor** and **Preview** switch between panes. The native textarea highlights ordinary-sized sources and falls back to plain text for very large edits. The catalog contains full presentations and individual component examples.

Editing updates the preview after 160 ms. Invalid input preserves the last rendered SVG and displays the validation error. Choose 360, 768, 840 or 1280 px, or **Original** on a full-bleed diagram for its authored width. Ordinary examples start at 360 px on narrow screens. Screenshot examples open at their original size. Width, theme, aspect and slide selection apply to the preview. A view error leaves the validated document and its slide choices available. Color controls save token overrides into the JSON. Reference comparison displays the selected example's 840 px light baseline. The SVG source and accessible transcript are expandable. Inspect mode accepts a click on the SVG or a keyboard selection in the component picker and displays local bounds.

Import accepts UTF-8 JSON up to 256 KiB. JSON export saves the current editor text. SVG and PNG export use the last rendered preview. PNG rendering scales up to 2×, with a 4096 px side limit and a 16 million pixel canvas cap.

Both editors save valid edits in browser storage. Restore draft opens the most recent successful save across tabs. Reset example reloads the example and keeps that recovery copy. Both editors try to save a pending valid edit before switching documents or when the page is hidden. If storage refuses a save, Export JSON can still save the active text to a file. When you next reset, switch examples, import or restore, choose Cancel to keep editing, or confirm to discard the unsaved edit and continue. The previous recovery copy stays available until another valid edit saves successfully. An invalid edit leaves the last saved draft available. Local storage and clipboard access follow browser policy.

## Source and generated artifacts
`app.mjs` wires the DOM controls in `markup.mjs`. It shares the session and catalog modules with the React studio and imports the common interface stylesheet through `style.css`. `shared.mjs` supplies browser helpers. `scripts/build-offline.py` follows the portable entry points' local imports and packages the catalog JSON and desktop light SVGs. The offline page's Content Security Policy allows the hashed script and stylesheet, embedded references and export blobs. The loopback preview serves the playground and its public assets.

To rebuild, run `python3 scripts/build-offline.py` with Node.js available to check the generated script. Verify the packaged file with `python3 scripts/build-offline.py --check`. Run `python testing/portable-flows.py` with Python Playwright and Chromium to test file-origin downloads, drafts, keyboard inspection and the loopback clipboard.
