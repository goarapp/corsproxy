# corsproxy: Multi-Protocol Web Development Proxy Stack

## Architecture Overview

**corsproxy** is a production-grade, multi-protocol web development proxy stack designed for high-performance development, testing, and cross-origin integration. It moves beyond a single-prefix CORS proxy into a modular, protocol-agnostic proxy gateway supporting:

1. **HTTP/REST CORS Proxy (`/api/proxy/`)**: Advanced HTTP forwarding with header rewriting (`reqHeaders`, `resHeaders`), HTML content extraction (`extract=1`), format conversion (CSV/XML/RSS to JSON), in-memory TTL caching, and headless JavaScript rendering via Puppeteer/Chromium.
2. **Wisp Protocol WebSocket Tunnel (`/wisp/`)**: Powered by MercuryWorkshop's `wisp-js`, providing high-performance raw TCP/WebSocket tunneling for Bare-Mux, Epoxy TLS, libcurl.js, and Ultraviolet-compatible clients.
3. **Analytics & Session Observability**: Exact request/response data capture stored durably in MySQL and archived to MEGA S3 in 5-minute session windows (`session.json`, `log.json`, request/response bodies).

---

## Protocol Matrix & Capabilities

| Protocol / Service | Endpoint | Transport | Key Features |
|---|---| --- |---|
| **HTTP CORS Proxy** | `/api/proxy/:targetUrl` | HTTP/1.1 & HTTP/2 | Header rewrites, content extraction, CSV/XML/JSON conversion, TTL caching, dynamic JS rendering. |
| **Wisp Tunnel** | `/wisp/` | WebSocket (`upgrade`) | TCP stream tunneling, Bare-Mux / Epoxy TLS client support, low-overhead framing. Wisp v1 and v2 are selected at the WebSocket upgrade boundary; v2 uses the wisp-js subprotocol signal. |
| **Analytics & Logging** | `/api/trpc/` | JSON-RPC / HTTP | Session idle auto-flush, S3 log storage, analytics-grade request/response capture. |

---

## Security & Self-Hosting Guidelines

- **No Manus Login**: All proxy features and API key generation are public and unauthenticated.
- **Self-Hosting Ready**: Packaged as a standard Node.js ES module app with SQLite/MySQL Drizzle persistence and optional S3 storage.
- **Upstream Safety**: Public-unicast destination allowlisting for HTTP and raw TCP; Wisp uses wisp-js destination filtering with loopback/private protections while ports 1–65535 remain available.


## Mercury Workshop compatibility

The legacy `@mercuryworkshop/bare-mux` API remains documented for existing Ultraviolet and EpoxyTransport deployments, but upstream marks bare-mux deprecated. New integrations should use Mercury Workshop `proxy-transports`; EpoxyTransport accepts a `wisp` option, while CurlTransport accepts a `websocket` option. Both point to the authenticated `/wisp/` URL.
