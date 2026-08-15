# Deployment Verification Notes

On 2026-08-15, both published domains initially served a stale release immediately after checkpoint d43d58f1. A cache-busting shell request after a short propagation window returned `<title>NULL Proxys — Open-Source CORS Proxy</title>`. The live page was then opened and waited for rendering at `https://corsproxy-hqtpqkwn.manus.space/?release=f92d7dd4-confirmed`.

The propagated deployment now verifies:

| Verification | Result |
| --- | --- |
| Browser title | `NULL Proxys — Open-Source CORS Proxy` |
| Visible navigation brand | `NULL Proxys` |
| Extraction documentation | `extract=1 & selector=...` visible |
| Conversion documentation | `input=csv/xml & output=json` visible |
| TTL documentation | `ttl=seconds` visible |
| Header rewrite documentation | `reqHeaders & resHeaders` visible |

Production propagation is confirmed for release f92d7dd4.
