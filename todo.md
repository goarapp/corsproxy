# Project TODO

- [x] Enhance session manager and proxy logger with rich analytics-grade event context (method, target URL, query params, status, duration, request/response headers, bodies, and S3 archives)

- [x] Dark theme (black/grey/red/white) Grok-inspired CSS variables
- [x] Premium landing page with hero section
- [x] API key generation UI (no login required)
- [x] Usage instructions / documentation section on landing page
- [x] Code examples section (curl, JavaScript, Python)
- [x] API key generation backend (tRPC public procedure)
- [x] Database schema for API keys table
- [x] CORS proxy endpoint (/api/proxy)
- [x] API key validation middleware
- [x] Rate limiting display / key stats
- [x] Vitest tests for proxy and key generation
- [x] Database schema for proxy_logs table (request + response data)
- [x] Logging helper to insert proxy log records
- [x] Integrate logging into /api/proxy endpoint
- [x] Test logging end-to-end
- [x] Update proxy_logs schema to LONGTEXT for unlimited body storage
- [x] Remove all truncation and filtering from logger
- [x] Capture binary response bodies as LONGBLOB
- [x] Add additional metadata fields (content-type, encoding, full raw URL, query params)
- [x] Test full data capture end-to-end
- [x] Upload full proxy logs to S3 storage
- [x] Store log JSON + binary bodies as separate S3 objects
- [x] Save S3 URLs in the database for reference
- [x] Update GitHub token and push
- [x] Add MEGA S3 credentials as environment secrets
- [x] Create custom S3 storage module using AWS SDK with MEGA endpoint
- [x] Update proxy logger to use MEGA S3 instead of Manus built-in
- [x] Test MEGA S3 uploads end-to-end
- [x] Refactor logging to capture exact request/response data (not full HTML)
- [x] Implement session-based logging with 5-minute idle timeout
- [x] Auto-flush sessions to database and S3 on inactivity
- [x] Deploy to production
- [x] Add path-based proxy URLs at /api/proxy/:targetUrl
- [x] Add opt-in JavaScript rendering with render=true for GET/HEAD
- [x] Keep legacy query/header target URL support
- [x] Add Chromium runtime configuration for deployment
- [x] Update public usage documentation and examples
- [x] Add unit coverage for path target resolution and render flags
- [x] Save checkpoint and prepare the updated deployment for publishing
- [x] Implement `reqHeaders` query override parameter support
- [x] Implement `resHeaders` query override parameter support (including header removal via empty value)
- [x] Update landing page and docs to feature corsproxy.io compatible URL formats and header rewrites
- [x] Write unit tests for request and response header rewrites
- [x] Save checkpoint and prepare deployment

- [x] Implement HTML extraction with selector, titleSelector, bylineSelector, strip, format, and maxChars parameters
- [x] Implement CSV/XML/RSS-to-JSON conversion with input and output parameters
- [x] Implement optional in-memory response caching using ttl seconds
- [x] Update landing-page documentation for extraction, conversion, caching, and header rewrites
- [x] Add unit tests for extraction, conversion, and TTL cache behavior
- [x] Run the full Vitest suite and TypeScript/build checks
- [x] Run end-to-end smoke tests against the live dev server
- [x] Save the final production checkpoint
- [x] Align the visible browser title and navigation brand with NULL Proxys

- [x] Replace the local filesystem Wisp dependency with a deployable Git-based dependency and verify the dev server restart
- [x] Define the authenticated raw TCP relay transport contract, fixed port, and safe destination policy
- [x] Implement raw TCP relay telemetry and archive connection lifecycle data exclusively to the existing database and MEGA S3 path
- [x] Add raw TCP integration tests and operator-facing connection instructions
- [x] Deploy raw TCP only on hosting that supports a dedicated publicly reachable TCP listener
- [x] Define a versioned API-key handshake for the direct raw TCP relay on configurable port 1080
- [x] Add shared destination policy controls for direct TCP and TCP-over-Wisp sessions
- [x] Require and validate API keys on Wisp transport handshakes
- [x] Capture direct TCP and Wisp connection lifecycle, target metadata, bytes, and errors in the existing database and MEGA S3 archives
- [x] Add direct TCP and authenticated Wisp integration tests plus client/operator setup documentation
- [x] Capture verified Wisp destination or stream metadata in transport archives, or enforce and document the protocol-level limitation
- [x] Add automated Wisp upgrade tests covering unauthenticated rejection and authenticated routing behavior
- [x] Run the production build after the remaining Wisp transport validation is complete

- [x] Ensure Wisp v1 and v2 protocol options are fully supported and routed correctly under /wisp/
- [x] Add unit/integration tests covering Wisp v1 client upgrade requests

- [x] Fix TCP relay DNS resolution to correctly resolve and connect to public hostnames
- [x] Add robust integration tests for direct TCP hostname resolution and echoing
- [x] Verify production build and test suite with the updated TCP relay

- [x] Build interactive advanced-client setup guide component with client type selector (Wisp v1, Wisp v2, Bare-Mux / Ultraviolet, Direct Raw TCP)
- [x] Embed live API-key binding into client setup snippets
- [x] Add copy-to-clipboard success feedback and configuration validation checklist

- [x] Install Tailscale binaries in sandbox and verify tailscale status capabilities
- [x] Provide clear auth instructions for joining the tailnet securely

- [x] Update client setup wizard and docs in IntegrationGuide.tsx to feature goar.tail414ccf.ts.net:1080 for Direct TCP relay
- [x] Add deployment instructions for running corsproxy on the Tailscale goar node
