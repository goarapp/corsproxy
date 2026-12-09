# Proxy-Browser integration decision

The upstream repository was inspected from its GitHub page and a separate shallow clone at `/tmp/Proxy-Browser-inspection` on 2026-12-09. The upstream project is MIT-licensed and remains a separate PWA client rather than a replacement for corsproxy.

## What Proxy-Browser provides

`goar-xyz/Proxy-Browser` is a standalone browser PWA. Its README describes a Scramjet 2.1.0 service-worker client, Wisp transports through Epoxy and libcurl.js, client-side HAR capture, encrypted browser session snapshots, proxy health checks, DoH, and Vercel serverless routes. The browser-side implementation is distributed across `sw.js`, `js/proxy`, `js/browser`, and `js/modules`.

Its server-side relay is implemented in `api/fetch.js`. That function accepts a target URL through a query parameter or JSON body, permits only `http:` and `https:`, rejects private or loopback IPv4 ranges, forwards a selected method, headers, and body, follows redirects, and returns the upstream body with CORS headers. The repository also contains `api/proxy-check.js` for public HTTP health probes and `api/doh.js` for DNS-over-HTTPS resolution. Session persistence in `api/session.js` is an encrypted S3-compatible object-store vault intended for Vercel deployments.

The upstream client also supports Wisp and WebSocket-oriented browser behavior, but those connections are made by browser transports to Wisp endpoints. It is not a general-purpose inbound reverse proxy server and it does not provide corsproxy's API-key database, public-unicast DNS policy, MySQL telemetry, MEGA S3 archival, direct TCP relay, or the existing HTTP content features.

## Compatibility with corsproxy

corsproxy already has the stronger shared security boundary needed for a self-hosted service: API-key authentication, DNS resolution before outbound connection, public-unicast-only destination checks, ports 1 through 65535, Wisp v1/v2, direct TCP, dynamic rendering, and detailed private request/response/stream archival. The existing HTTP handler buffers responses so it can support extraction and conversion. Proxy-Browser's relay contract is useful because it gives the browser client a simple JSON/query-based HTTP fallback that maps cleanly to the existing target URL model.

The implementation therefore uses the following compatibility surface:

- `POST /api/fetch` is added as an alias-style relay endpoint for Proxy-Browser-compatible clients. It accepts `url` in the query string or JSON body and forwards the request method, safe headers, and body.
- `GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS /api/reverse-proxy` and the wildcard form `/api/reverse-proxy/*` expose the same relay with explicit reverse-proxy naming. The target may be supplied by `url`, `x-target-url`, or the URL suffix.
- Both endpoints require the existing `x-api-key` header or `apikey` query parameter. They use the existing public destination resolver, so public DNS names and external ports remain allowed while internal, metadata, private, link-local, reserved, multicast, and loopback targets remain blocked.
- Responses are streamed from the upstream response to the client. Hop-by-hop headers are removed. CORS response headers are added. Redirects are returned as upstream responses instead of being followed by the server, so the browser client can preserve normal navigation semantics.
- HTTP telemetry is written through the existing private MySQL and MEGA S3 logger. The reverse-proxy route captures request metadata, request body, response headers, and the complete response body before final archival while streaming the same bytes to the caller.
- Wisp v1/v2, the CORS proxy, and direct TCP remain unchanged. Users may still supply their own proxy configuration through those existing client paths. Provider-owned proxy credentials are not introduced.

## License and source handling

No upstream source files are copied into the corsproxy runtime. The project keeps its own MIT license and identity. The upstream repository and its third-party notice file are recorded here, and the site links to the upstream project when describing browser-client integration. This avoids creating a stale fork of the PWA while preserving a clear attribution trail for the adapted relay contract.

## Deployment decision

The combined platform remains a normal self-hostable Node/Express application. A reverse-proxy route is implemented in the existing server rather than adding Vercel-specific functions. This keeps API keys, destination policy, MySQL telemetry, MEGA S3 archival, Wisp, and direct TCP under one configuration model. The upstream PWA can use the compatibility endpoint when deployed separately, and the corsproxy documentation provides the endpoint and API-key setup for that integration.

## Sources

- Upstream repository: https://github.com/goar-xyz/Proxy-Browser
- Upstream README: https://raw.githubusercontent.com/goar-xyz/Proxy-Browser/main/README.md
- Upstream relay: https://raw.githubusercontent.com/goar-xyz/Proxy-Browser/main/api/fetch.js
- Upstream health probe: https://raw.githubusercontent.com/goar-xyz/Proxy-Browser/main/api/proxy-check.js
- Upstream license: https://raw.githubusercontent.com/goar-xyz/Proxy-Browser/main/LICENSE
