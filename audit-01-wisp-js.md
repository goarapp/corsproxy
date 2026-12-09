# Audit 01: `@mercuryworkshop/wisp-js`

> This file records the pre-fix findings from the initial module audit. The implemented corrections and current compatibility position are in [MERCURY_COMPATIBILITY_AUDIT.md](./MERCURY_COMPATIBILITY_AUDIT.md).

The corsproxy integration uses the correct upstream server entry point and successfully type-checks, but its v2 documentation and several security/telemetry claims do not match the pinned Wisp implementation. The most important confirmed issue is that `?version=2` does not select Wisp v2: the upstream router selects v2 only when the WebSocket request includes `Sec-WebSocket-Protocol` and the server option `wisp_version` is 2. The current `version` query parameter is therefore advisory at best, and the generated client examples can silently negotiate v1 unless the actual client adds a subprotocol.

## Upstream package and API surface

The lockfile pins the GitHub tarball at commit `c8d95ca222e162e6cc01c891ce5a8c9f0955a857`. That commit identifies the package as `@mercuryworkshop/wisp-js` version 0.4.1 and exposes three entry points: the root package, `/client`, and `/server`. The server entry point exports the `server` namespace, packet helpers, logging, and extensions. The server namespace exports `ServerStream`, `ServerConnection`, `routeRequest`, `parse_real_ip`, and the mutable `options` object. [1] [2]

The normal Node integration is an HTTP server `upgrade` listener that calls `wisp.routeRequest(request, socket, head)`. `routeRequest` owns WebSocket upgrade handling, creates a `ServerConnection` for a trailing-slash Wisp path, performs the Wisp handshake, runs the packet loop, and closes streams when the WebSocket ends. The corsproxy call shape is compatible with this contract: it passes the original request, socket, head, and an optional connection-options object. [3] [4]

The upstream server options include hostname and port blacklists/whitelists; `allow_direct_ip`, `allow_private_ips`, and `allow_loopback_ips`; TCP and UDP enable flags; per-host and total stream limits; DNS method, TTL, servers, and result order; proxy-client IP parsing; Wisp v2 enablement; and a v2 MOTD. The local declaration only names the blacklist/whitelist, direct/private/loopback, and TCP/UDP flags, plus an open index signature. It is sufficient for the current assignments, but it hides useful supported options and does not document the fact that the router also depends on the request's WebSocket subprotocol header. [5]

The package's v2.0-to-v1 fallback behavior is implemented in the client. A v2 client opens the WebSocket with subprotocol `wisp-v2`; if that attempt errors, it retries as v1. The changelog records a fix for this downgrade path in 0.4.1. [6] [7]

## Protocol expectations

Wisp multiplexes multiple TCP and UDP sockets over one WebSocket. Every binary packet has a one-byte type, a little-endian four-byte stream ID, and a payload. Stream ID zero is reserved for connection setup in v2. CONNECT creates a TCP or UDP stream, DATA carries bytes, CONTINUE applies backpressure to TCP streams, CLOSE terminates a stream, and INFO negotiates the v2 version and extensions. UDP support is optional in v2; v1 specifies UDP as mandatory. [8] [9]

Wisp v1 requires a standard WebSocket handshake with a trailing-slash endpoint. The server sends an initial CONTINUE packet on stream zero, and the client waits for that packet before normal traffic. A v1 client can send CONNECT and DATA without waiting for a per-stream confirmation. [9]

Wisp v2 requires the WebSocket request to contain `Sec-WebSocket-Protocol`; the value is unspecified by the protocol, while the upstream client uses `wisp-v2`. The server first sends INFO on stream zero. The client replies with INFO, then the server sends stream-zero CONTINUE. If the client receives CONTINUE first, it treats the connection as v1. This is a wire-level requirement, not a query-string convention. [8] [10]

The upstream server accepts TCP and UDP streams when their corresponding options are enabled. It buffers client-to-destination data per stream, sends CONTINUE packets as buffer capacity returns, and sends CLOSE packets with protocol reason codes when a destination is blocked or cannot be opened. The upstream source does not expose a JSON or HTTP error body for a stream failure; failure is represented inside the WebSocket by a Wisp CLOSE packet and then stream/socket cleanup. [4] [11]

The Wisp endpoint must end in `/` for the standard Wisp path. The upstream router treats a non-trailing-slash path as the older wsproxy-style single-destination mode rather than a multiplexed Wisp connection. corsproxy normalizes `/wisp` to `/wisp/`, which is compatible with this requirement. [3] [8]

## corsproxy integration findings

`package.json` uses the correct upstream package family and the lockfile pins a reproducible commit. `server/_core/index.ts` imports `{ server as wisp }` from the root package, sets `wisp.options`, installs instrumentation, authenticates the HTTP upgrade before routing, and calls `routeRequest`. The type check passes with `pnpm exec tsc --noEmit`. [12]

The `/wisp` and `/wisp/` path handling is correct. The server changes the extension-less form to `/wisp/` before passing the request to Wisp. This is necessary because upstream `routeRequest` uses a trailing slash to distinguish Wisp from wsproxy mode. [3] [12]

The API-key gate is compatible with browser clients. `wispAuth.ts` accepts `apikey` in the URL or a string `x-api-key` header and returns an HTTP 401, 403, or 503 response before the WebSocket upgrade is handed to Wisp. Browser WebSocket constructors cannot freely add arbitrary request headers, so the documented query-string form is the practical browser path. Wisp itself has no knowledge of corsproxy API keys and does not authenticate this credential at the protocol layer. The project should describe this as an outer HTTP upgrade gate, not Wisp authentication. [12] [13]

The current `version` and `wisp_version` query parameters are not used by upstream `routeRequest`. corsproxy parses them and passes `{wisp_version: 1}` or `{wisp_version: 2}` to `routeRequest`, but upstream immediately overwrites the effective version: it selects v2 only when `request.headers["sec-websocket-protocol"]` exists and `options.wisp_version === 2`; otherwise it selects v1. Therefore `/wisp/?version=2` alone cannot force v2. The generated Integration Guide snippets at lines 124–140 and 193–201 advertise `version=2` as the protocol selector but do not show a WebSocket subprotocol. This is a confirmed documentation defect. [3] [12] [14]

The v2 claim is conditionally correct for Bare-Mux/Epoxy clients that actually create a WebSocket with a subprotocol. It is not correct as a property of the URL alone. The guide should either state that the client must send `Sec-WebSocket-Protocol` such as `wisp-v2`, or remove the version query parameter from the compatibility story and rely on the upstream client's negotiation/fallback behavior. [10] [14]

TCP and UDP are enabled in the server options. That matches the package defaults and the protocol's stream model. However, corsproxy's own `transportPolicy.ts` is not invoked by `wisp.routeRequest`; the comments claiming that the same public-unicast resolver is used for HTTP, Wisp, and raw TCP are false for Wisp. Wisp applies its own `filter.is_stream_allowed` and `net.lookup_ip` implementation. [5] [11] [12]

The upstream Wisp filter blocks loopback, unspecified, broadcast, link-local, carrier-grade NAT, private, and reserved IP ranges by default. It permits direct IP literals when `allow_direct_ip` is true, and it does not apply the project-local `isPublicRoutableAddress` function. The local documentation additionally claims that multicast and documentation addresses are blocked across all transports. That stronger claim is not established by the pinned Wisp filter: its explicit blocked ranges do not include multicast, and the code path is separate from corsproxy's `ipaddr.js` allowlist. This is a confirmed documentation/security-policy mismatch for Wisp. [11] [12] [14]

The Wisp DNS behavior differs from `transportPolicy.ts`. Upstream resolves a hostname to one address, caches it, and connects to that address. Its documented default DNS cache TTL is 120 seconds, but the pinned `net.mjs` compares `Date.now() - cache_entry.time` directly to `options.dns_ttl`, so the implemented expiration threshold is effectively 120 milliseconds unless a caller supplies a value in milliseconds. This is an upstream implementation quirk, not introduced by corsproxy, but it affects performance and DNS-rebinding assumptions. Wisp also supports configurable resolver mode, custom DNS servers, and result order; corsproxy does not set or expose these options. [5] [11]

The Wisp protocol does not provide HTTP-style status semantics for stream creation. A blocked destination, invalid destination, failed DNS lookup, refused connection, or network error becomes a CLOSE packet with a protocol reason, commonly `0x48` for intentionally blocked destinations or `0x03`/network-error handling for connection failure. The corsproxy HTTP JSON errors in `wispAuth.ts` apply only before upgrade and cannot describe post-upgrade stream failures. Documentation and telemetry should not promise an HTTP 4xx/5xx response for Wisp CONNECT failures. [8] [11] [13]

The instrumentation correctly patches `ServerConnection.create_stream` and `close_stream`, records stream ID, TCP/UDP type, requested host and port, resolved remote address when the underlying socket exposes one, and active-stream counts. It also records connection-level byte counts and archives both directions. The archive note is accurate in one important respect: the Wisp files are WebSocket wire bytes, not decoded upstream TCP/UDP payloads. [12] [15] [16]

The wire archive and byte counters have narrower semantics than the UI suggests. The `socket.on("data")` listener records bytes from the HTTP/WebSocket transport, and the patched `socket.write` records bytes written by the server transport. These counts include WebSocket handshake/framing/control traffic and Wisp packet headers, not only destination payload. They can also include the upgrade response because instrumentation is installed before `routeRequest`. The report and UI should label these as WebSocket wire bytes, not Wisp payload bytes or upstream TCP/UDP bytes. A decoded packet/payload counter would require instrumentation inside Wisp's `ServerStream` send/receive paths.

The telemetry wrapper has a stream-count edge case. `registerWispStream` increments `activeStreams` immediately when CONNECT is received, before policy validation and before the destination socket opens. `closeWispStream` decrements it when the stream is closed, so the live count is transiently an attempted-stream count. The final close sets the connection count to zero, which is reasonable for a dashboard but loses the distinction between clean WebSocket closure, handshake rejection, and individual stream failures unless the connection's error/status path is populated separately. [15]

The archive currently records only the first destination in the top-level `destinationHost`, `destinationAddress`, and `destinationPort` fields and stores all stream destinations inside metadata. That is consistent with a multiplexed connection, but the documentation must say that top-level destination fields are primary-stream summaries rather than connection-wide destination values. The implementation does preserve the full stream list at finalization. [12] [16]

## Confirmed gaps

- The Integration Guide presents `?version=2` as sufficient Wisp v2 selection. Upstream selection requires a `Sec-WebSocket-Protocol` header and `options.wisp_version === 2`; the URL parameter is not interpreted by the library. [3] [14]
- The project documentation says the Wisp and HTTP/raw-TCP transports share the same public-unicast policy. Wisp uses upstream `filter.mjs` and `net.mjs`, not `transportPolicy.ts`. [11] [12]
- The documentation says multicast is blocked for Wisp, but the pinned Wisp filter's explicit default deny ranges do not include multicast. [11] [14]
- The documentation treats Wisp byte archives and counters as transport payload evidence. They are raw WebSocket socket bytes, including framing and likely upgrade/control traffic. [12] [15]
- The current local declaration omits named server exports (`ServerConnection`, `ServerStream`, `parse_real_ip`) and option fields that exist upstream. It does not currently break the build because the application uses only `server.options` and `routeRequest`, but it makes future integration errors easier to hide. [2] [5] [12]
- The project has no explicit Wisp integration test proving v1 negotiation, v2 INFO negotiation, UDP extension advertisement, stream CLOSE reason handling, or the required trailing-slash behavior. The TypeScript check passes, but that does not verify wire compatibility.

## Optional ideas, not required gaps

- Expose Wisp stream limits and DNS options through configuration. The upstream API supports them, but the current product may intentionally use unlimited streams and system DNS.
- Add a Wisp MOTD to state API-key, destination, rate, and logging policy. The protocol defines a server MOTD extension, but absence of an MOTD is valid.
- Add decoded Wisp packet telemetry alongside wire archives. This is useful for dashboards but is not required for protocol correctness.
- Use a dedicated WebSocket server/connection hook or upstream stream wrappers for payload-level counters. This would reduce ambiguity but changes the current low-touch integration.
- Pin and document the exact commit or package version in an audit note. The current lockfile already provides reproducibility.

## Recommended changes

1. Fix the Integration Guide and architecture/specification text. State that v2 requires the WebSocket subprotocol header and that `version=2` is not an upstream Wisp selector. Show a client that uses the upstream `ClientConnection` or explicitly constructs `new WebSocket(url, "wisp-v2")`.
2. Add a server-side assertion or diagnostic log that reports the effective negotiated version from the request header and `wisp.options.wisp_version`. Do not imply that the query parameter changed the protocol unless the application itself enforces that policy before routing.
3. Decide whether Wisp should use the project-local public-unicast policy. If yes, implement a Wisp-compatible resolver/filter hook or fork/wrap the destination socket path. At minimum, align documentation with upstream behavior and explicitly test multicast, documentation ranges, IPv4-mapped IPv6, direct IP literals, DNS failures, and DNS rebinding.
4. Rename Wisp wire metrics and archive fields to make their unit explicit, such as `websocketBytesClientToServer` and `websocketBytesServerToClient`. Add decoded Wisp packet/payload metrics only if the dashboard needs upstream traffic volume.
5. Expand `wisp-js.d.ts` with the upstream server exports and documented option fields, or import types from the package if the package exposes usable declarations. Keep the open index signature only as a compatibility escape hatch.
6. Add integration tests with a real WebSocket client: v1 without a subprotocol; v2 with `wisp-v2`; v2 request with only `?version=2` and no subprotocol; a TCP CONNECT; a UDP CONNECT; a blocked destination; and a malformed or early-close handshake. Assert INFO/CONTINUE ordering and CLOSE reason behavior.

## References

[1]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-client-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/package.json "Pinned wisp-js package manifest"
[2]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-client-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/src/entrypoints/server.mjs "wisp-js server entry point"
[3]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-client-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/src/server/http.mjs "wisp-js HTTP upgrade router"
[4]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-client-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/src/server/connection.mjs "wisp-js server connection and stream implementation"
[5]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-client-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/src/server/options.mjs "wisp-js server options"
[6]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-client-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/src/client/connection.mjs "wisp-js client connection and fallback behavior"
[7]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-client-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/CHANGELOG.md "wisp-js changelog"
[8]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-protocol/v2/protocol.md "Wisp v2 protocol specification"
[9]: https://github.com/MercuryWorkshop/wisp-protocol/blob/v1/protocol.md "Wisp v1 protocol specification"
[10]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-protocol/v2/protocol.md "Wisp v2 WebSocket and handshake rules"
[11]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-client-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/src/server/filter.mjs "wisp-js destination filter"
[12]: file:///home/ubuntu/cors-proxy/server/_core/index.ts "corsproxy Wisp upgrade integration"
[13]: file:///home/ubuntu/cors-proxy/server/wispAuth.ts "corsproxy Wisp upgrade authentication"
[14]: file:///home/ubuntu/cors-proxy/client/src/pages/IntegrationGuide.tsx "corsproxy Wisp integration guide"
[15]: file:///home/ubuntu/cors-proxy/server/wispTelemetry.ts "corsproxy Wisp telemetry"
[16]: file:///home/ubuntu/cors-proxy/server/transportLogger.ts "corsproxy transport archive implementation"
