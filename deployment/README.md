# Build and deployment

The production app consists of static HTML, CSS, JavaScript, SVG and images. Each browser validates, lays out and exports its own presentations and interactive compositions. The host serves the same release to every user.

## Local Studio with Herd

With Herd and Node.js 22.12 or newer, run these commands from the project root.

```sh
npm --prefix frontend ci
npm --prefix frontend run build
(cd frontend/dist && herd link presentation --secure)
```

Open the [Studio library](https://presentation.test/). Herd serves `frontend/dist/` directly at the site root and needs no review server. Run `npm --prefix frontend run build` again after changing the source.

Browser drafts are stored per origin. Export and import the editable source to move a draft between Herd, Vite, the loopback review server and GitHub Pages.

## Local alternatives

For live development, run `npm --prefix frontend ci` and `npm --prefix frontend run dev`, then open the URL printed by Vite.

To review the production build on loopback, run `npm --prefix frontend run build` and `npm run review`. Open the address printed by the review server, which defaults to [http://127.0.0.1:4178/studio/](http://127.0.0.1:4178/studio/). The server snapshots the built files at startup. Restart it after rebuilding. Set `STUDIO_TEST_PORT` to use a different port.

## GitHub Pages

In **Settings → Pages → Build and deployment**, choose **GitHub Actions**. The **Studio** workflow verifies the engine, plugin Node tests and production React build. It exercises desktop editing and a mobile touch profile in Chromium, offline playback in Chromium, Firefox and WebKit, and the standalone editor on file and loopback origins. It also runs independent schema/XML, portable build and packaging regressions. A successful `main` push or manual run deploys that build to Pages. The deployment job links to the site. Use the [release checklist](../checklists/RELEASE.md) for native Desktop, platform-specific pixel comparisons and final-origin checks.

The Vite configuration uses relative asset URLs, so it works under a repository path or a custom domain. The published site contains the static build from `frontend/dist/`. [Studio workflow](../.github/workflows/studio.yml) · [GitHub Pages deployment guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Static hosting

Publish the contents of `frontend/dist/` on a static HTTPS host or CDN. Use a trailing slash when mounting under a subpath such as `/studio/`. The built URLs are relative. Apply these headers to the React build.

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; font-src data:; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
```

Serve the `interactive-*.html` runners with `Content-Security-Policy: frame-ancestors 'self'` as the complete CSP response header. The interactive runners carry their own content policy with hashes for the embedded script and stylesheet. This lets Studio load compositions inside its sandboxed preview.

| Resource | Cache-Control |
| --- | --- |
| Entry HTML and stable filenames such as `studio.svg` | `no-cache` with an ETag or Last-Modified validator |
| Content-hashed files under `assets/` | `public, max-age=31536000, immutable` |

Enable Brotli or gzip on the host for JavaScript, CSS, SVG and HTML. Serve each file with its normal MIME type. Publish hashed assets before switching the entry HTML and keep previous hashed assets available while older tabs or cached entry pages can reference them. The local review host exercises the cache policy and conditional requests. Delivery capacity and compression depend on the selected host. Smoke-test the final origin, reference images, clipboard, and JSON, SVG and PNG downloads there.

## Portable studio and release archive

The release checks load the loopback API modules without starting a server and run the agent CLI against both [skill examples](../skills/visual-studio/examples/). The dashboard must validate as HTML and the deck as JSON, both without warnings.

Distribute `playground/offline.html` for a self-contained file. Its embedded script and stylesheet use their own hash-based policy. From the project root, `npm run preview` serves the portable source interface on loopback.

For a single deck, `npm run present -- input.json output.html` produces a standalone player with the source JSON. This is a separate artifact from the editable Studio.

After testing the production build, run `python3 scripts/package-release.py`. In a checkout the packager selects Git-tracked paths and reads their current working-tree bytes, so include all new release files in the Git inventory first. In an extracted ZIP it reads the included manifest. It rebuilds the selected sources with the installed frontend dependencies, compares every built asset to the tested `frontend/dist/` and checks the offline editor. Using those same sources, it prepares the plugin and follows its local marketplace entry to the plugin manifest. It checks the three advertised skills, loads the registration modules named in the hook descriptor, runs the adapter demo and exports a standalone deck. Both HTML outputs must contain their exact editable source.

The archive uses the package name as its root directory. The publisher verifies its contents and writes the ZIP and detached SHA-256 to the adjacent `release/` directory, or to an external directory given by `--output-dir`. Identical retries reuse the archive and restore a missing checksum. A conflicting ZIP or checksum stops publication and preserves the existing files. Use a new version for changed release bytes. The ZIP includes its checksum manifest, and the publisher writes a local copy to `quality-assurance/manifest-sha256.json` after confirming the published pair. Git ignores the generated local copy. For trial packaging, use a separate checkout and output directory.
