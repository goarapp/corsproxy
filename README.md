# corsproxy

### The browser-first CORS and multi-protocol proxy stack

`corsproxy` combines a production CORS proxy, Wisp v1/v2 transport gateway, optional raw TCP relay, reverse proxy routes, encrypted browser sessions, and an installable browser PWA. It is designed for developers who need a usable proxy service without giving up control of the browser runtime or session data.

The product has two distinct layers:

- **Proxy services** run on the server and handle authenticated HTTP forwarding, reverse proxying, Wisp multiplexing, direct TCP relay, request telemetry, and session storage.
- **Proxy Browser** runs as an installable PWA on the user’s device. It owns tabs, cookies, storage, navigation, proxy selection, fingerprints, screenshots, and page interaction.

The MCP integration is a bridge to that live PWA. The server does not create a second browser session for MCP. When the PWA is unavailable, MCP returns `DEVICE_BROWSER_OFFLINE`.

## What it includes

| Service | Purpose |
| --- | --- |
| CORS proxy | Authenticated HTTP(S) forwarding with URL-at-end and query-parameter modes |
| Reverse proxy | Explicit reverse-proxy routes with the same authentication and destination policy |
| Wisp v1/v2 | Multiplexed browser transport for Scramjet, BareMux, Epoxy, and libcurl clients |
| Raw TCP | Optional authenticated TCP relay for externally reachable public destinations |
| Browser PWA | Full-page installable browser with local tabs, sessions, proxy controls, HAR capture, and developer tools |
| MCP bridge | Remote control of the connected device PWA through an authenticated WebSocket bridge |
| Session vault | API-key-scoped encrypted browser session snapshots backed by configured storage |
| Telemetry | Detailed request, response, Wisp stream, and connection metadata for the owner’s configured storage/dashboard |

## Architecture

```text
┌──────────────────────┐       HTTPS / Wisp / TCP        ┌──────────────────────┐
│ Developer application│ ───────────────────────────────▶ │ corsproxy server     │
└──────────────────────┘                                 │ auth · proxy · logs  │
                                                         │ Wisp · TCP · MCP     │
┌──────────────────────┐  authenticated WebSocket        └──────────┬───────────┘
│ Installed Proxy      │ ◀───────────────────────────────────────────┘
│ Browser PWA          │
│ tabs · cookies · DOM │
│ storage · fingerprint│
└──────────────────────┘
```

The MCP path is intentionally device-canonical:

1. The PWA creates or resumes its API-key-scoped browser session.
2. The PWA opens `/browser-bridge?profile=...` outbound over WebSocket.
3. An MCP client calls `POST /mcp` with the same API key and profile.
4. The server forwards the command to the matching PWA connection.
5. The PWA executes the action locally and returns the result.

## Quick start

### Requirements

- Node.js 22+
- pnpm 10+
- MySQL-compatible database for API keys and metadata
- S3-compatible storage for encrypted session and telemetry archives when cloud persistence is enabled

```bash
git clone https://github.com/goar-xyz/Proxy-Browser.git
cd Proxy-Browser
pnpm install
cp .env.example .env  # if your deployment provides one
pnpm check
pnpm test -- --run
pnpm build
pnpm start
```

The server listens on `PORT` or port `3000`. The PWA is served from the browser bundle and can be installed from a secure HTTPS deployment.

## API key flow

Generate a session key through the public tRPC procedure:

```bash
curl -X POST https://goar.app/api/trpc/apiKey.generate \
  -H 'content-type: application/json' \
  --data '{"json":{"label":"my application"}}'
```

Use the key with the HTTP proxy:

```bash
curl 'https://goar.app/api/proxy/https://example.com' \
  -H 'x-api-key: cpx_your_key'
```

Use it with MCP:

```json
{
  "url": "https://goar.app/mcp?profile=default",
  "headers": { "x-api-key": "cpx_your_key" }
}
```

Treat API keys and handoff URLs as bearer credentials. Do not commit them, put them in client-side source, or paste them into public issue trackers.

## MCP device bridge

The PWA’s developer tools section exposes connection state and an authorization toggle. The bridge supports:

- `browser_list_tabs`
- `browser_navigate`
- `browser_read_page`
- `browser_click`
- `browser_type`
- `browser_back`
- `browser_screenshot`

Bridge connections are isolated by API-key record and profile. Requests have IDs, timeouts, and disconnect cleanup. The server returns `DEVICE_BROWSER_OFFLINE` when the PWA is not connected and `DEVICE_BROWSER_TIMEOUT` when it does not respond in time.

## Configuration

The deployment must provide the database and storage settings used by the existing server implementation. Keep credentials server-side. The PWA receives only its API key and never receives the owner’s storage credentials.

Important runtime settings include:

- `PORT` — HTTP service port.
- `NODE_ENV=production` — production runtime mode.
- Database variables used by the Drizzle/MySQL adapter.
- MEGA/S3-compatible storage variables used by encrypted sessions and archives.
- `RAW_TCP_ENABLED=true` and `RAW_TCP_PORT` — opt-in direct TCP listener on TCP-capable hosting.

Public-target safety remains enabled for proxy transports. Localhost, private, link-local, reserved, and cloud-metadata destinations remain blocked.

## Cloudflare deployment

Cloudflare can provide DNS, TLS, WAF, caching, and edge routing for this service. The full Node/Express runtime, database, WebSocket bridge, Wisp handling, optional TCP listener, and long-lived storage workers require a compatible origin runtime. A Cloudflare Worker or Pages static deployment alone is not a drop-in replacement for this repository.

Recommended production layout:

1. Run the Node service on a persistent origin that supports WebSockets and the required database/storage connections.
2. Put `goar.app` and `www.goar.app` in the Cloudflare zone.
3. Point DNS to the origin and enable the orange-cloud proxy for HTTPS traffic.
4. Configure Cloudflare SSL/TLS to **Full (strict)**.
5. Keep WebSockets enabled and bypass caching for `/mcp`, `/browser-bridge`, `/wisp`, and API routes.
6. Cache only immutable PWA assets and static documentation.
7. Verify the API, PWA install manifest, WebSocket bridge, Wisp, and proxy routes from the public domain.

Do not put API keys or S3 secrets in Cloudflare Pages variables that are exposed to the browser. Store server credentials only in the origin runtime or a server-side secret manager.

## Verification

```bash
pnpm check
pnpm test -- --run
pnpm build
node --check proxy-browser/js/modules/device-bridge.js
git diff --check
```

The repository includes focused bridge tests for authentication, profile routing, offline handling, and timeouts, alongside the existing proxy, Wisp, transport, and storage coverage.

## Project layout

```text
server/                  Express server, API routes, proxy transports, MCP bridge
server/deviceBridge.ts   Authenticated PWA WebSocket bridge
server/mcp.ts            MCP JSON-RPC endpoint and browser tool forwarding
proxy-browser/           Installable browser PWA
proxy-browser/js/        Browser state, tabs, proxy workers, HAR, sessions, bridge
client/public/openapi.json  Published HTTP contract
PROXY_BROWSER_INTEGRATION.md  Browser, session, and MCP integration guide
RAW_TCP_DEPLOYMENT.md    Direct TCP deployment constraints
Dockerfile               Reproducible Node production image
```

## License

MIT. See [LICENSE](./LICENSE).

Proxy transport and browser components retain their upstream licenses and attributions. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
