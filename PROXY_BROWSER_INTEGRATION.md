# Proxy-Browser incorporation

The complete `goar-xyz/Proxy-Browser` repository is incorporated under `proxy-browser/`. The imported upstream tip is `4e909ba016c42bbb36bdfb753fa8f86dee89058e`, fetched from `https://github.com/goar-xyz/Proxy-Browser` on 2026-12-09. The import uses a Git subtree-style merge without squashing, so the upstream commit history remains available while corsproxy keeps its own root history and identity.

## Repository boundary

The subtree preserves the upstream PWA entrypoint, static assets, Scramjet and transport engines, service worker, manifests, serverless API source, README, MIT license, `THIRD_PARTY_NOTICES.md`, and Vercel configuration. It does not overwrite the root `package.json`, root `api/`, root `client/`, or corsproxy server modules. The upstream subtree contains 71 tracked files at the imported tip.

The only upstream runtime edits are the two seams needed for the combined deployment:

- `proxy-browser/js/modules/s3-sessions.js` creates one API key per browser tab/session through the existing unauthenticated key generator, retains it in `sessionStorage` across reloads, and uses that key as the sole browser-session credential.
- `proxy-browser/js/core/config-and-dom.js` and the worker transport prepend the same-origin `/wisp/` endpoint, with the browser-session API key in the WebSocket query string. The upstream Wisp candidates remain as fallbacks when key generation is unavailable.

## Mounted PWA

The full PWA is served at `/proxy-browser/` in development and production. Relative assets continue to resolve inside that directory. The upstream service worker registers `./sw.js` with the directory scope, so its Scramjet scope is `/proxy-browser/` rather than the corsproxy application root. The project route manifest includes `/proxy-browser/`, and the main corsproxy navigation links directly to it.

Opening `/proxy-browser/` without a key creates a fresh browser-session API key. Reloads in the same tab retain that key; a new tab or browser context creates a different key. Supplying only `?apikey=YOUR_API_KEY` restores the browser session identified by that key. The same key authenticates the browser’s Wisp, HTTP compatibility, DoH, proxy-check, and MEGA session calls.

## Authenticated compatibility APIs

The combined Express server supplies the upstream API concepts through corsproxy-owned routes:

- `/api/fetch` remains the authenticated Proxy-Browser-compatible HTTP relay. It uses the existing public-unicast destination resolver, allows ports 1 through 65535, preserves upstream status and headers, streams the body, and archives request/response data through private MySQL and MEGA S3 telemetry.
- `/api/proxy-check` performs an authenticated public-destination health probe.
- `/api/doh` performs an authenticated DNS-over-HTTPS lookup through Cloudflare or Google DoH.
- `/api/session` provides an authenticated encrypted-session object adapter backed by the existing MEGA S3 bucket. The authenticated API-key record identifies the session object; no session ID or client encryption key is accepted or required. Session payloads remain client-side encrypted with the API key before storage.

All compatibility APIs accept `x-api-key` or `?apikey=`. They retain the same internal-target blocking policy as the other corsproxy transports. The upstream `proxy-browser/api/` files remain in the subtree as source and attribution material; the self-hosted Express adapters are the runtime path so API-key enforcement, storage configuration, and deployment behavior stay consistent with corsproxy.

## Licensing and privacy

The upstream MIT license and third-party notices remain in the subtree. corsproxy remains open source under its root license and keeps the upstream repository link in its documentation. No provider-owned IPVanish proxy credentials or routes are introduced. Proxy traffic and compatibility-session data continue to use the existing private telemetry and MEGA S3 configuration rather than third-party analytics collectors.

## Sources

- Upstream repository: https://github.com/goar-xyz/Proxy-Browser
- Imported upstream commit: https://github.com/goar-xyz/Proxy-Browser/commit/4e909ba016c42bbb36bdfb753fa8f86dee89058e
- Upstream README: https://raw.githubusercontent.com/goar-xyz/Proxy-Browser/main/README.md
- Upstream relay source: https://raw.githubusercontent.com/goar-xyz/Proxy-Browser/main/api/fetch.js
- Upstream session source: https://raw.githubusercontent.com/goar-xyz/Proxy-Browser/main/api/session.js
- Upstream license: https://raw.githubusercontent.com/goar-xyz/Proxy-Browser/main/LICENSE

## Free proxy pool and embedded browser

The imported PWA already had a live proxy-feed and self-healing transport path. It now adds an official ProxyScrape machine-readable JSON feed as a fallback when the upstream Goar feed is unavailable. The client accepts only HTTP/HTTPS or SOCKS5 entries with valid ports, at least 85% reported uptime, at most 1.5 seconds reported latency, and elite or anonymous HTTP anonymity. It keeps at most 30 ranked entries and rotates among nodes marked healthy by the client liveness results on each browser transport request. The upstream Goar feed remains the preferred source.

The browser is now the primary `/` experience and opens directly at `/proxy-browser/`; the integration guide remains available at `/docs` and the service contract at `/openapi.json`. Each browser session creates its own API key. Public free proxies are untrusted third-party infrastructure. The UI and guide state that sensitive traffic should use HTTPS and a user-owned Wisp or proxy configuration instead.

ProxyScrape documents its public API filters and a maximum list size of 2,000 entries. Its maintained MIT-licensed mirror documents JSON metadata including protocol, country, anonymity, uptime, latency, ASN, ISP, and last-checked time. The independent `monosans/proxy-list` documentation also warns that open proxy operators can observe, log, or alter traffic, so the integration does not present free nodes as privacy infrastructure.

- ProxyScrape API documentation: https://docs.proxyscrape.com/api-reference/public-api/get-proxy-list
- ProxyScrape free-list mirror: https://github.com/proxyscrape/free-proxy-list
- Independent open-proxy warning and metadata reference: https://github.com/monosans/proxy-list

Rotation is opt-in. The imported browser now defaults to Wisp or a user-selected proxy, and it clears any previously stored public free-node selection unless `Rotate public free proxies` is enabled in the browser settings. This prevents a feed refresh from silently routing traffic through third-party infrastructure.


## Integrated browser polish

The mounted `/proxy-browser/` route is a full-page PWA. The browser exposes an explicit fullscreen control and requests fullscreen only from that user gesture. The homepage iframe grants fullscreen permission with `allowFullScreen`.

The browser no longer accepts endpoint, bucket, access-key, or secret-key overrides. Session snapshots remain AES-256-GCM encrypted in the browser using the API key as the only passphrase, while `/api/session` uses the authenticated corsproxy MEGA S3 adapter. A fresh browser-session API key is retained only for that tab/session and can be supplied through `?apikey=` to resume it. MEGA credentials remain server-side.

The maintained Goar feed remains preferred, with ProxyScrape JSON as fallback. The browser stores and displays source, accepted nodes, filtered nodes, last update, and the next three-hour refresh time. Public free-proxy rotation remains opt-in and disabled by default.

The corsproxy contract is published at `/openapi.json` and is linked from the browser side menu. It documents HTTP proxying, reverse proxy compatibility, proxy checks, DoH, API-key-only encrypted sessions, the Wisp WebSocket upgrade, and the raw TCP handshake note.

## Device back and agent handoff

The browser shell keeps an app-history entry so Android hardware back and browser back first close the topmost menu, drawer, or management page; when no shell surface is open, back navigates the active tab’s normal history. The same behavior is available from the bottom navigation back button.

The browser menu can copy an AI-agent handoff link. The link contains the profile identifier and that profile’s API key, so opening it in another browser context resumes the same encrypted `/api/session` object, cookies, bookmarks, history, tabs, fingerprint, location, and active proxy metadata. The link is a bearer credential and must be treated like a password. It gives an agent the same browser session for handoff; it does not grant native device control or bypass the API-key and destination safety policies.

## Authenticated MCP device bridge

The server exposes a Streamable HTTP-style MCP endpoint at `POST /mcp`, but it is only a bridge and tools layer. Authenticate with `Authorization: Bearer cpx_...` or `x-api-key: cpx_...`; `?apikey=` remains available for clients that can only configure a URL. Set `profile` to the browser profile identifier. The installed PWA opens an outbound authenticated WebSocket at `/browser-bridge?profile=...` and remains the canonical browser runtime: tabs, cookies, storage, navigation, proxy selection, fingerprinting, screenshots, and page interaction stay on the user’s device.

The MCP tool set is `browser_list_tabs`, `browser_navigate`, `browser_read_page`, `browser_click`, `browser_type`, `browser_back`, and `browser_screenshot`. Example MCP configuration is `https://your-domain.example/mcp?profile=default`; send the API key as a header whenever the MCP client supports headers. The endpoint rejects missing or inactive keys and returns `DEVICE_BROWSER_OFFLINE` when the matching PWA profile is not connected. It never launches Puppeteer or creates a server-side browser fallback. Bridge commands have request IDs, bounded timeouts, and cleanup on disconnect; responses are `no-store` with `Referrer-Policy: no-referrer`.

The PWA and MCP interface share the same API-key/profile namespace, so the user and agent operate the same live browser session. The WebSocket bridge is intentionally not owned by the service worker; it runs in the active PWA page. Users can inspect its connection state and pause or resume agent control from the developer tools section, which is unlocked through the existing browser-version gesture.
