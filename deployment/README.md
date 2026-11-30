# Build and deployment

The production app consists of static HTML, CSS, JavaScript, SVG and screenshot PNG files. Each browser validates, lays out and exports its own presentations. The host serves the same release to every user.

From the project root, install and build with Node 22.12 or newer.

```sh
npm --prefix frontend ci
npm --prefix frontend run build
npm run review
```

Open [the local production studio](http://127.0.0.1:4178/studio/). The review host binds to loopback, snapshots the built files at startup and prints its address. Restart it after rebuilding. Set `STUDIO_TEST_PORT` to use a different port.

## GitHub Pages

In **Settings → Pages → Build and deployment**, choose **GitHub Actions**. The **Studio** workflow checks the renderer, builds the React app and runs its Chromium smoke tests on pull requests and pushes to `main`. A successful `main` run deploys that same build to Pages. To redeploy, choose **Actions → Studio → Run workflow** on `main`. The deployment job links to the published site.

The Vite configuration uses relative asset URLs, so it works under a repository path or a custom domain. The published site contains the static build from `frontend/dist/`. [Studio workflow](../.github/workflows/studio.yml) · [GitHub Pages deployment guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Static hosting

Publish the contents of `frontend/dist/` on a static HTTPS host or CDN. Use a trailing slash when mounting under a subpath such as `/studio/`. The built URLs are relative. Apply these headers to the React build.

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; font-src data:; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
```

| Resource | Cache-Control |
| --- | --- |
| Entry HTML and stable filenames such as `studio.svg` | `no-cache` with an ETag or Last-Modified validator |
| Content-hashed files under `assets/` | `public, max-age=31536000, immutable` |

Enable Brotli or gzip on the host for JavaScript, CSS, SVG and HTML. Serve each file with its normal MIME type. Publish hashed assets before switching the entry HTML and keep previous hashed assets available while older tabs or cached entry pages can reference them. The local review host exercises the cache policy and conditional requests. Delivery capacity and compression depend on the selected host. Smoke-test the final origin, reference images, clipboard, and JSON, SVG and PNG downloads there.

## Portable studio and release archive

Distribute `playground/offline.html` for a self-contained file. Its embedded script and stylesheet use their own hash-based policy. From the project root, `npm run preview` serves the portable source interface on loopback.

After testing the build, run `python3 scripts/package-release.py`. In a checkout, the release source inventory comes from Git-tracked paths and their current working-tree contents. From an extracted release, it uses the included inventory. The packager rebuilds the selected sources in a temporary tree using the installed frontend dependencies and verifies byte-for-byte agreement with the tested `frontend/dist/`. It writes the ZIP and detached SHA-256 to the adjacent `release/` directory.
