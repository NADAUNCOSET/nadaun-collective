# Collective Cloudflare build

This package builds the current NAS source. It does not reuse an older deployment or replace the existing macOS `node_modules` link placeholder. Source, dependency staging, temporary files and build output stay under this NAS project.

Preparation, dependency install and build:

On this Windows PC, run these commands through the existing `Z:\_Site\nadaun-collective` NAS mapping. UNC config resolution failed; using Y: reached transformation but Windows real-path resolution returned Z:, causing a mixed-drive output error. Use the existing Z: spelling consistently. This is the same NAS source/output, with no local copy or new drive mapping. macOS/Linux and Cloudflare Builds use their normal project path.

```powershell
node cloudflare/build.mjs --prepare
# Set TMP, TEMP and npm cache to cloudflare/.build/tmp and .build/npm-cache.
# On Windows UNC paths, invoke npm's JavaScript CLI with node, not npm.cmd.
npm ci --prefix cloudflare/.build/source --ignore-scripts --no-audit --no-fund
node cloudflare/build.mjs
node --test cloudflare/routing.test.mjs
wrangler deploy --dry-run --config cloudflare/wrangler.jsonc
```

Wrangler publishes only `.build/public`. Existing Cloudflare media manifest mappings and public asset/security headers are retained. Unknown API paths and dotfiles return 404 instead of the SPA shell. Browser Gemini key injection is disabled and the existing no-key fallback remains; this public portfolio does not contain a provider credential.

Ordinary compiled files use Cloudflare's asset-first delivery and generated `_headers`; they do not run this Worker. Only the two fixed manifest overrides are forced through the Worker. Unmatched requests reach the Worker, where API/dotfiles return 404 and extensionless application navigation receives the compiled SPA. Public build validation rejects private/source files and an `api/` asset tree. This optimization does not apply to the private AIO application, whose complete authentication gate remains required.

Cloudflare documents direct static-asset requests as free/unlimited; Worker code invocations remain subject to the account's plan, including the Free plan's shared 100,000 requests/day. This configuration minimizes code invocations rather than promising unlimited API traffic. No paid-plan change is included. References: [static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/).

`preparation-proof.json` records current source and public output hashes/bytes after an actual successful build. A successful build or dry run is not a live deployment or domain verification. The parent operator owns deployment, canonical hostname attachment and public verification.

For Cloudflare Git integration, the build command must perform these preparation/install/build steps before `wrangler deploy --config cloudflare/wrangler.jsonc`. Account authorization and a successful Git-triggered deployment must be checked separately; adding this configuration does not establish Git integration.

## www.nadaun.co redirect (2026-12-22)

`www-redirect/` is a separate Worker (`nadaun-www-redirect`) that only sends `www.nadaun.co/*` to the same path on `nadaun.co` with 308. It does not build or change the main site. Deploy from a Cloudflare-authenticated PC inside `cloudflare/www-redirect`: `wrangler deploy --config wrangler.jsonc`, then `node verify-live.mjs` (exit 0). `before-20261222.json` is the pre-deploy record: www did not resolve. Undo: `wrangler delete --config wrangler.jsonc`. Deployed 2026-12-22 (version `780f78f4`); `after-20261222.json` is the post-deploy record: 16/16 passed.

## Image budget (2026-12-22)

`image-budget.mjs` fails `build.mjs` when an image referenced by the compiled HTML, JS or CSS is over 500,000 bytes, missing from the build, or unreadable on `media.nadaun.co`. When releasing from a separate candidate folder, run `node cloudflare/image-budget.mjs <candidate-folder>` before `wrangler deploy`. Fix by exporting a smaller WebP under a **new filename** (`*.webp` is cached for one year as immutable). Do not request a new `media.nadaun.co` address before uploading it: the 404 is cached at the edge for four hours. The globe texture `public/earth_day_8k.webp` keeps 8K detail around Seoul, where the camera closes in, and less detail elsewhere; the original `earth_day_8k.jpg` stays as its source.

It also rejects page images that are not WebP, because only `*.webp` gets the one-year cache (favicons, the Apple touch icon and `nadaun_logo.png` are exempt). The original JPG/PNG files in `public/starlogin` and `public/earth_clouds.png` stay as sources and for pages already open. `RollingImages` in `ServiceHubV2.tsx` loads and decodes the next photo before switching, so a slow connection holds the current photo instead of showing an empty tile.

## Sub-site links (2026-12-22)

`sub-site-links.mjs` fails `build.mjs` when the compiled hub stops linking one of the separately deployed sub-sites (`photo`, `video`, `signage`, `shop`, `wedding`), or when a `*.nadaun.*` address is misspelled. nadaun.co is the front door, so a dropped link hides a whole business: `signage.nadaun.co` had been live with no entrance from the hub at all until the SIGNAGE links were added to `AboutBusinesses.tsx` and `public/services-guide.html`. Add a new public sub-site to `REQUIRED_SITES`; own addresses and the media bucket belong in `SUPPORT_HOSTS`. For a separate candidate folder run `node cloudflare/sub-site-links.mjs <candidate-folder>` before `wrangler deploy`. `node cloudflare/sub-site-links.mjs --live` reads the published hub, its compiled assets and `/services-guide`, then calls every linked address and exits 1 on anything that does not answer — run it after a release and on a routine check.

Because Windows cannot build this project from the NAS path (`fs.realpathSync.native` turns the mapped drive back into a UNC path and Vite's root normalization then loses the leading slash), build from a local copy of `cloudflare/.build/source` and copy the output back. `_private/operations/signage-link-20261222/candidate-diff.mjs` compares a pre-change build with the changed one after erasing filename hashes, so a release can be shown to contain only the intended change.

## Image cache (2026-12-22)

`cache-rules.mjs` owns the generated `_headers`. Content images (`*.webp`, `/assets/*`) keep one year; fixed-name icons and the search logo get one day so a replacement still reaches visitors. `build.mjs` fails when an image referenced by the compiled site has no positive `max-age`. For a separate candidate folder run `node cloudflare/cache-rules.mjs <candidate-folder> --write` before `wrangler deploy`. Do not add `/*.png`: Cloudflare joins duplicate headers from overlapping rules. List a new fixed name in `FIXED` instead.
