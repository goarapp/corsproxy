# corsproxy: Production-Grade Multi-Protocol Proxy Specification

## 1. Core Services & Endpoints

- **HTTP/REST CORS Proxy (`/api/proxy/`)**:
  - Supports path-based (`/api/proxy/https://...`), query-based (`?url=`), and header-based (`x-target-url`) target resolution.
  - Full feature parity with corsproxy.io: `reqHeaders`, `resHeaders`, `extract=1` (with selectors, strip, formatting, maxChars), CSV/XML/RSS-to-JSON conversion, and in-memory TTL caching.
  - Exact request/response logging to MySQL and 5-minute idle-timeout archiving to MEGA S3 (`proxy-logs/` and `proxy-sessions/`).

- **Wisp WebSocket Multiplex Tunnel (`/wisp/`)**:
  - Powered by MercuryWorkshop wisp-js (`@mercuryworkshop/wisp-js`).
  - Real-time WebSocket connection tracking: records active tunnel handshakes, remote peer metadata, active multiplexed streams, bytes transferred (up/down), and connection duration.
  - Exposed via tRPC procedures (`proxy.wispStats`) for live dashboard telemetry.

- **Developer Transport Diagnostics Panel**:
  - Built-in UI on the landing page enabling developers to test HTTP proxying, inspect response headers, and verify Wisp tunnel connectivity against the local server endpoint.

## 2. Stability & Branding

- **Zero-Flashing UI**: Stable client-side hydration, memoized base URLs, and pre-computed static state to eliminate mounting flashes.
- **Unified Branding**: Standardized across the codebase and metadata as **corsproxy**.
- **No Manus Login**: Fully public, developer-first access with one-click API key generation.
