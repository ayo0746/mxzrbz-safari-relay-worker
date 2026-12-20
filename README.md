# mxzrbz Safari Relay — Cloudflare Worker

Safari-compatible relay implemented as a single Cloudflare Worker module.

## Files

| File | Purpose |
|---|---|
| `src/index.js` | Worker entrypoint, `/healthz`, optional `RELAY_KEY` cookie gate, API/CDN/HLS rewriting |
| `wrangler.toml` | Worker name `mxzrbz-safari-relay`, compatibility date, `workers_dev = true` |
| `package.json` | `wrangler deploy` / `wrangler dev` scripts |
| `.gitignore` | ignores local Wrangler state |

## Deploy with Wrangler

```powershell
cd C:\Users\Administrator\Desktop\ai\mxzrbz_worker
$env:CLOUDFLARE_API_TOKEN='<token with Workers Scripts:Edit>'
$env:CLOUDFLARE_ACCOUNT_ID='<account id>'
npx wrangler secret put RELAY_KEY
npx wrangler deploy
```

`RELAY_KEY` is optional. If set, first visit:

```text
https://mxzrbz-safari-relay.<workers-subdomain>.workers.dev/videoList?uid=1&key=<RELAY_KEY>
```

The first valid `key` request sets a one-year HttpOnly Secure cookie, so subsequent page/asset/API/HLS requests work without the key in the URL.

If `RELAY_KEY` is not set, open:

```text
https://mxzrbz-safari-relay.<workers-subdomain>.workers.dev/videoList?uid=1
```

Verify:

```powershell
curl.exe https://<worker-host>/healthz
# {"ok":true}
```

## Cloudflare API token permissions

Create a token at <https://dash.cloudflare.com/profile/api-tokens> with:

- Account → Workers Scripts → Edit
- Account → Account Settings → Read
- Zone → Workers Routes → Edit (optional, only for custom domain)
- User → Memberships → Read (if the account list is needed)

## Behavior

- `/rest_get` and `/rest_post` are forwarded to `nonoapi.szkrj.com` with Android WebView UA and origin headers.
- `actionId=40` CDN response is rewritten to `<worker-origin>/imfile`.
- `/imfile/*` proxies encrypted covers; browser still decrypts with the bundle's AES key.
- `/hls/m3u8` rewrites TS segment URLs to `/hstream/*`; `/hls/key` proxies the 16-byte key.
- JS assets are rewritten: API base becomes same-origin, HLS/CDN bases become same-origin, and the 180-second client trial cutoff is disabled.
- `/videoList`, `/videoDetail`, `/videoTest` auto-add `uid=1`.
- Browser never needs Alook or a custom UA; the Worker supplies the UA upstream.
