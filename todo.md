
- [x] Inspect goar-xyz/Proxy-Browser in a separate clone, including README, package metadata, license, relay API, proxy checks, session storage, and third-party notices
- [x] Record the MIT-license and source-handling decision in PROXY_BROWSER_INTEGRATION.md without replacing the existing corsproxy identity or copying the upstream PWA runtime
- [x] Add API-key-authenticated Proxy-Browser-compatible /api/fetch relay support with query and JSON-body target contracts
- [x] Add explicit /api/reverse-proxy and /api/reverse-proxy/:targetUrl routes with public-unicast destination validation and ports 1-65535
- [x] Preserve upstream response status, headers, redirects, streaming, binary bodies, and CORS behavior while filtering hop-by-hop headers
- [x] Archive reverse-proxy request/response metadata and bodies through the existing private MySQL and MEGA S3 telemetry path
- [x] Expand the landing page and integration guide with reverse-proxy service selection, Proxy-Browser fallback examples, and use cases
- [x] Add reverse-proxy target extraction tests and verify authentication, public requests, private-target rejection, JSON-body routing, and path-suffix routing end to end
- [x] Re-run the full test suite, TypeScript check, production build, and route smoke tests
