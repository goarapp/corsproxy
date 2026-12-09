# Mercury Workshop compatibility audit

The corsproxy Wisp endpoint is compatible with Mercury Workshop's `wisp-js` routing model, but the previous client examples overstated URL-only version selection and treated all destination policies as identical. The implementation now translates explicit `version=1|2` query parameters into the upgrade signal that `wisp-js` actually consumes, while the documentation distinguishes HTTP/raw-TCP policy from Wisp's upstream filter.

## Wisp protocol and server

Mercury's Wisp protocol multiplexes TCP and UDP streams over one WebSocket. Wisp v1 is the simpler mode. Wisp v2 adds an INFO handshake and extension negotiation, including optional authentication extensions. [1]

The pinned package is the GitHub tarball at commit `c8d95ca222e162e6cc01c891ce5a8c9f0955a857`, exposing the server entry point and a mutable `options` object. The normal Node integration calls `server.routeRequest(request, socket, head)`. corsproxy uses that integration shape and performs API-key authentication before handing the socket to Wisp. [2] [3]

The upstream router chooses v2 when the request includes `Sec-WebSocket-Protocol` and `options.wisp_version` is `2`; otherwise it chooses v1. A query string is not interpreted by the upstream library. corsproxy now maps `version=2` to the `wisp-v2` subprotocol signal and removes that signal for `version=1`. Requests without an explicit version retain normal client negotiation behavior. [4]

The server enables TCP and UDP streams, permits direct public IP destinations, and disables private and loopback targets. Wisp's filter and resolver are separate from corsproxy's `transportPolicy.ts`, so the project documentation now states that HTTP/raw TCP and Wisp have related but distinct enforcement paths. The Wisp protocol reports stream failures inside WebSocket CLOSE packets rather than HTTP JSON responses after upgrade. [5] [6]

The existing instrumentation captures destination metadata and exact WebSocket socket bytes. Those byte counts include WebSocket framing, control traffic, Wisp packet headers, and possibly upgrade bytes. They are not decoded upstream payload counters. The transport documentation already describes this distinction, and the compatibility text now avoids presenting Wisp archives as raw destination payload.

## Bare-Mux and the current transport API

`@mercuryworkshop/bare-mux` implements the TOMPHTTP Bare client interface and accepts transport modules through `BareMuxConnection.setTransport(path, args)`. Its README marks the project deprecated and points new work to `proxy-transports`. The existing corsproxy snippets retain Bare-Mux syntax for legacy Ultraviolet deployments, use the documented worker path shape, and identify the successor. [7]

`proxy-transports` keeps the same broad transport concept but exposes a `ProxyTransport` interface directly. corsproxy does not need to implement that browser-side interface because it is the server endpoint. Its responsibility is to provide an authenticated Wisp URL and preserve WebSocket protocol behavior.

## EpoxyTransport and epoxy-tls

Mercury's EpoxyTransport constructs an `EpoxyClient` with an options object containing `wisp`, for example `wss://example.com/wisp/`. The Bare-Mux integration remains valid when the transport module is supplied with an object containing the Wisp URL. corsproxy's examples now describe this as EpoxyTransport through legacy Bare-Mux rather than claiming that corsproxy ships the client transport itself. [8]

The API key belongs in the Wisp URL because a browser WebSocket client cannot depend on arbitrary custom request headers. corsproxy therefore authenticates the upgrade at the HTTP boundary, before Wisp negotiation.

## libcurl.js and CurlTransport

Mercury's CurlTransport is the browser transport built around libcurl.js. Its option is named `websocket`, not `wisp`. The transport also supports a `transport: "wsproxy"` alternative and a `connections` tuple for libcurl session limits. corsproxy supports the Wisp path used by CurlTransport; it does not claim to provide wsproxy mode. New client documentation should use `new LibcurlClient({ websocket: "wss://.../wisp/" })` and place the API key in the URL. [9]

## Ultraviolet and Scramjet

Ultraviolet uses service-worker interception and adopted Bare-Mux in v3. Its own README says the project is unsupported and superseded by Scramjet. corsproxy can serve as the authenticated Wisp backend for compatible client configurations, but it is not an Ultraviolet application server and does not provide Ultraviolet's service-worker rewriting layer. [10]

Scramjet is the current Mercury Workshop successor for interception-based browser proxy work. Its repository is a client/application project with its own build and runtime requirements. corsproxy's role remains the protocol gateway: HTTP CORS forwarding, Wisp TCP/UDP tunneling, and optional direct TCP relay. [11]

## Bare protocol boundary

Bare is a TOMPHTTP client/server interface for forwarding HTTP and WebSocket traffic. The specifications define the transport-facing server contracts separately from Wisp. corsproxy's `/api/proxy` endpoint is a CORS-oriented HTTP forwarder, while `/wisp/` is a Wisp WebSocket tunnel. The project should not describe the HTTP endpoint as a Bare Server implementation unless a dedicated Bare Server v3 endpoint is added. [12]

## Implemented changes

- Added `server/wispVersion.ts` to translate explicit Wisp version query parameters into the header signal consumed by the pinned `wisp-js` router.
- Added five focused tests covering v1, v2, existing subprotocols, default negotiation, and query-path normalization.
- Enabled and documented `wisp.options.wisp_version = 2` while retaining v1 compatibility.
- Expanded `server/types/wisp-js.d.ts` with upstream server options and named server exports.
- Corrected client examples to use the documented Bare-Mux worker path and labeled Bare-Mux as legacy.
- Added the `proxy-transports` successor and corrected policy wording for Wisp versus HTTP/raw TCP.

## References

[1]: https://github.com/MercuryWorkshop/wisp-protocol/blob/v2/protocol.md "Wisp v2 protocol specification"
[2]: https://www.npmjs.com/package/%40mercuryworkshop%2Fwisp-js "Wisp JavaScript package documentation"
[3]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/src/entrypoints/server.mjs "Wisp server entry point"
[4]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/src/server/http.mjs "Wisp HTTP upgrade router"
[5]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/src/server/options.mjs "Wisp server options"
[6]: https://raw.githubusercontent.com/MercuryWorkshop/wisp-js/c8d95ca222e162e6cc01c891ce5a8c9f0955a857/src/server/filter.mjs "Wisp destination filter"
[7]: https://github.com/MercuryWorkshop/bare-mux "Bare-Mux repository and deprecation notice"
[8]: https://github.com/MercuryWorkshop/EpoxyTransport "EpoxyTransport documentation"
[9]: https://github.com/MercuryWorkshop/CurlTransport "CurlTransport documentation"
[10]: https://github.com/titaniumnetwork-dev/Ultraviolet "Ultraviolet repository and status"
[11]: https://github.com/MercuryWorkshop/scramjet "Scramjet repository"
[12]: https://github.com/tomphttp/specifications "TOMPHTTP specifications"
