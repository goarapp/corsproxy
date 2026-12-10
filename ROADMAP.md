# corsproxy roadmap

## Product direction

corsproxy is a browser-first proxy platform. The installed Proxy Browser PWA is the canonical browser runtime, and the server is the authenticated bridge between an external agent and the user’s live browser session.

The server does not need to create a second browser to provide the capabilities described in the product vision. The PWA can apply the profile’s proxy, user-agent, locale, timezone, fingerprint, WebRTC, screen, hardware, cookie, storage, and navigation settings locally. The agent sends intent through MCP, the server authenticates and routes the command to the matching PWA profile, and the PWA executes it on the device.

This design keeps the user and agent in the same session. It also avoids copying cookies and browser state into a separate server-side Chromium instance.

## Target architecture

```text
Agent
  │ MCP / HTTPS + API key + profile
  ▼
Bridge server
  │ authentication, authorization, routing, timeouts, audit metadata
  │ Wisp / HTTP / TCP proxy transports where requested by the browser
  ▼
Installed PWA on the user’s device
  │ tabs, DOM, cookies, storage, proxy, fingerprint, location, HAR, screenshots
  ▼
Destination website
```

The bridge server owns identity and delivery. The PWA owns browser execution. A disconnected device is an explicit product state: MCP returns `DEVICE_BROWSER_OFFLINE` rather than creating a fallback browser.

## Completed foundation

- API-key-scoped browser sessions.
- Profile-specific browser state and encrypted session synchronization.
- PWA tabs, cookies, storage, navigation, proxy selection, location controls, fingerprint controls, HAR capture, and browser tooling.
- Wisp v1/v2 and libcurl-based browser transport paths.
- Authenticated MCP JSON-RPC endpoint.
- Authenticated `/browser-bridge` WebSocket connection.
- Profile and API-key isolation for bridge connections.
- Request IDs, command timeouts, disconnect cleanup, and explicit offline errors.
- PWA-side MCP commands for tab listing, navigation, reading, clicking, typing, back navigation, and snapshots.
- Visible PWA bridge status, authorization toggle, reconnect action, and lifecycle cleanup.
- Focused bridge tests for authentication, routing, offline handling, and timeouts.
- Canonical installable PWA manifest and updated OpenAPI/integration documentation.

## Phase 1 — Bridge security and session control

**Goal:** make remote control safe and understandable to users.

- Add an explicit bridge capability policy per profile: read-only, interaction, navigation, downloads, and session-management permissions.
- Require a user-visible approval action for a new agent or new handoff token.
- Replace raw API-key query parameters in bridge URLs with short-lived, scoped bridge grants while preserving API-key compatibility for existing clients.
- Add bridge grant expiration, revocation, rotation, and one-device or multi-device policy.
- Bind every command to API-key record, profile, bridge connection, agent label, and request ID.
- Add rate limits, maximum command duration, payload limits, and abuse detection per profile.
- Add a visible command activity log in the PWA with allow, deny, and disconnect controls.
- Keep credentials out of logs and redact API keys from telemetry and error messages.

**Exit criteria:** a user can see which agent is connected, what it requested, and revoke it without changing the browser session key.

## Phase 2 — Complete browser command surface

**Goal:** expose the useful browser capabilities through the live PWA rather than a remote browser clone.

- Add tab creation, activation, close, reload, forward, home, and current-tab selection.
- Add form submission, keyboard events, select controls, checkbox/radio controls, and file-download reporting.
- Add DOM queries, accessibility-tree summaries, page metadata, links, forms, and bounded text extraction.
- Add console logs, network event summaries, page load state, and navigation errors.
- Add scroll, viewport size, zoom, find-in-page, and reader-mode commands.
- Improve screenshot output from a local rendered viewport capture where the browser permits it; retain a safe DOM snapshot fallback for pages that cannot be captured.
- Add binary-result limits and streaming for large screenshots or downloads.
- Add a command schema version so clients can negotiate capabilities.

**Exit criteria:** an agent can complete normal browsing and form workflows in the same visible PWA session without server-side browser execution.

## Phase 3 — Profile consistency engine

**Goal:** make proxy, location, identity, and browser signals internally consistent.

- Define one profile manifest containing proxy, country, timezone, locale, language, UA, client hints, screen, hardware, WebGL, WebRTC, and cookie policy.
- Apply the manifest through one deterministic profile activation pipeline.
- Derive locale, timezone, language, and geolocation defaults from the selected proxy metadata when the user enables automatic matching.
- Add an explicit override indicator whenever the user chooses values that differ from the proxy location.
- Synchronize headers, client hints, navigator values, WebGL values, screen metrics, timezone, and locale after profile changes.
- Add a local diagnostics page that compares configured values with observed values.
- Test profile switching, new-session creation, restore-from-storage, and browser reload behavior.
- Document that client-side spoofing cannot guarantee acceptance by third-party anti-bot systems.

**Exit criteria:** a profile change produces one observable, repeatable browser configuration across all PWA request paths.

## Phase 4 — Transport and service hardening

**Goal:** make the server bridge and proxy layer ready for sustained use.

- Separate bridge traffic, browser transport traffic, ordinary CORS traffic, and raw TCP traffic in metrics and limits.
- Preserve public-destination safety checks across HTTP, Wisp, reverse proxy, and TCP paths.
- Add origin deployment health checks for API, WebSocket upgrades, Wisp v1/v2, and TCP where enabled.
- Add graceful shutdown that rejects new bridge commands and resolves pending commands cleanly.
- Add shared-state support if multiple server instances are deployed; in-memory bridge affinity is not sufficient for multi-instance routing.
- Add durable command and connection audit records without storing page contents or credentials unless the user has enabled that capture.
- Add retry rules only for delivery failures. Never retry a browser action blindly when it may have already executed.
- Add load tests for concurrent profiles, large screenshots, reconnect storms, and slow devices.

**Exit criteria:** a deployment can scale without cross-profile routing, duplicate actions, or hidden browser fallbacks.

## Phase 5 — Production deployment

**Goal:** deploy the correct split architecture at `goar.app`.

- Run the Node/Express bridge and proxy server on a persistent WebSocket-capable origin.
- Use Cloudflare for DNS, TLS, WAF, rate limiting, and edge routing.
- Keep `/mcp`, `/browser-bridge`, `/wisp`, and API routes uncached.
- Cache only immutable PWA assets and documentation.
- Configure Full (strict) TLS and WebSocket pass-through.
- Configure database and S3-compatible storage as server-side secrets.
- Decide whether the origin is a managed persistent service, container host, or self-hosted VM before production DNS cutover.
- Add staging hostname and health checks before switching `goar.app`.
- Verify PWA installation, bridge connection, MCP control, session restore, Wisp, CORS proxy, reverse proxy, and logging from the public domain.

**Exit criteria:** `goar.app` serves the PWA over HTTPS and MCP controls the same connected device session through the production bridge.

## Phase 6 — Commercial readiness

- Add organization, team, profile, and agent permissions.
- Add session sharing and revocable handoff links.
- Add usage quotas and transparent storage/traffic limits.
- Add billing only after the open-source self-hosted path is documented.
- Publish a short demo showing profile creation, proxy/location selection, agent control, and user takeover for a login or 2FA step.
- Complete dependency and upstream license review, including Wisp, Scramjet, Epoxy, libcurl, and bundled client libraries.
- Publish a security model covering API keys, bridge grants, storage encryption, telemetry retention, SSRF protections, and profile isolation.
- Add incident procedures for key rotation, bridge revocation, origin compromise, and storage credential rotation.

## Non-goals

- Do not create a hidden server-side browser when the PWA is disconnected.
- Do not copy user cookies or local storage into an unrelated remote profile.
- Do not claim that fingerprint controls guarantee bypass of CAPTCHAs or anti-bot systems.
- Do not expose storage credentials to the browser.
- Do not enable unrestricted private-network or cloud-metadata proxying.

## Release gates

A release is ready when all of the following are true:

```bash
pnpm check
pnpm test -- --run
pnpm build
node --check proxy-browser/js/modules/device-bridge.js
git diff --check
```

The production smoke test must also prove:

1. Missing and invalid API keys are rejected.
2. A connected PWA receives a command only for its API-key/profile pair.
3. A disconnected PWA returns `DEVICE_BROWSER_OFFLINE`.
4. A slow PWA returns `DEVICE_BROWSER_TIMEOUT`.
5. No MCP path launches `headlessBrowser.ts`.
6. Profile cookies, storage, proxy, and fingerprint state remain isolated.
7. The public deployment supports HTTPS, WebSocket upgrades, PWA installation, and session restoration.
