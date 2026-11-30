# Build and deployment

From the project root, run `npm --prefix frontend ci` and `npm --prefix frontend run build` with Node 22.12 or newer. Publish the contents of `frontend/dist/` on a static HTTPS host. Set the mount to end with a slash when deploying under a subpath, such as `/studio/`. The React build uses relative asset URLs and needs no runtime environment variables.

Configure these response headers on the host that serves the React build.

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
```

Serve JavaScript, CSS and SVG assets with their normal MIME types. The style allowance supports React's dynamic preview dimensions and theme variables. Blob image access is used for local PNG export. The loopback acceptance harness serves the same policy at `/studio/`.

```sh
node testing/serve-production.mjs
```

Open `http://127.0.0.1:4178/studio/`. Check the first render, reference images, clipboard and SVG, PNG and JSON downloads on the final HTTPS origin before publishing its URL.

Distribute `playground/offline.html` separately when a single-file experience is needed. It embeds a hash-based policy for its script and stylesheet. From the project root, `npm run preview` serves the portable source interface on loopback.

After building and verifying the release, run `python3 scripts/package-release.py`. It refreshes the file manifest and writes a versioned ZIP and its detached SHA-256 in the adjacent `release/` directory. The ZIP includes the source and the built `frontend/dist/`.
