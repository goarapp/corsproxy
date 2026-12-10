import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { mkdir, rm } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import path from "node:path";
import { nanoid } from "nanoid";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { getApiKeyByKey, incrementRequestCount } from "../apiKeyDb";
import { logProxyRequest, type FullProxyLogEntry } from "../proxyLogger";
import { getOrCreateSession, addLogToSession } from "../sessionManager";
import { renderDynamicContent } from "../dynamicRenderer";
import { getTargetUrl, isTruthyQueryValue } from "../proxyTarget";
import { resolvePublicHttpDestination } from "../transportPolicy";
import { applyRequestHeaders, applyResponseHeaders } from "../headerRewrites";
import { getCachedResponse, setCachedResponse, convertContent, extractContent } from "../proxyFeatures";
import { wispTelemetry } from "../wispTelemetry";
import { RawTcpRelay } from "../rawTcpRelay";
import { archiveTransportConnection } from "../transportLogger";
import { server as wisp } from "@mercuryworkshop/wisp-js";
import { authenticateAndRouteWispUpgrade } from "../wispAuth";
import {
  clearWispConnectionSocket,
  getWispStreamDestinations,
  installWispStreamInstrumentation,
  registerWispConnectionSocket,
} from "../wispTransportInstrumentation";
import { applyWispVersionSelection, normalizeWispRequestPath } from "../wispVersion";
import { createReverseProxyHandler, getReverseProxyTarget } from "../reverseProxy";
import { registerProxyBrowserCompatRoutes } from "../proxyBrowserCompat";
import { registerMcpRoutes } from "../mcp";
import { upgradeDeviceBridge } from "../deviceBridge";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

/**
 * Build a base log entry with all client metadata fields populated.
 */
function buildBaseLogEntry(
  req: express.Request,
  startTime: number,
  keyRecord: { id: number; key: string },
  targetUrl: string,
): Partial<FullProxyLogEntry> {
  const clientIp = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.socket.remoteAddress || null;
  return {
    apiKeyId: keyRecord.id,
    apiKey: keyRecord.key,
    method: req.method,
    targetUrl,
    rawTargetUrl: getTargetUrl(req),
    clientQueryString: req.originalUrl?.includes("?") ? req.originalUrl.split("?").slice(1).join("?") : null,
    clientIp,
    userAgent: (req.headers["user-agent"] as string) || null,
    origin: (req.headers["origin"] as string) || null,
    referer: (req.headers["referer"] as string) || null,
    acceptHeader: (req.headers["accept"] as string) || null,
    acceptLanguage: (req.headers["accept-language"] as string) || null,
    acceptEncoding: (req.headers["accept-encoding"] as string) || null,
    originalClientHeaders: req.headers as Record<string, string | string[] | undefined>,
  };
}

function logRejectedProxyRequest(
  req: express.Request,
  keyRecord: { id: number; key: string },
  targetUrl: string,
  status: number,
  message: string,
): Promise<void> {
  const startTime = Date.now();
  const base = buildBaseLogEntry(req, startTime, keyRecord, targetUrl);
  return logProxyRequest({
    ...base,
    apiKeyId: keyRecord.id,
    apiKey: keyRecord.key,
    method: req.method,
    targetUrl,
    rawTargetUrl: base.rawTargetUrl ?? null,
    clientQueryString: base.clientQueryString ?? null,
    requestHeaders: null,
    requestContentType: (req.headers["content-type"] as string) || null,
    requestBody: null,
    requestBodyRaw: null,
    requestSize: null,
    responseStatus: status,
    responseStatusText: status === 403 ? "Forbidden" : "Bad Gateway",
    responseHeaders: null,
    responseContentType: "application/json",
    responseContentEncoding: null,
    responseBodyBuffer: Buffer.from(JSON.stringify({ error: "Target blocked", message })),
    responseSize: Buffer.byteLength(message),
    durationMs: 0,
    upstreamRequestedAt: null,
    upstreamRespondedAt: null,
    clientIp: base.clientIp ?? null,
    userAgent: base.userAgent ?? null,
    origin: base.origin ?? null,
    referer: base.referer ?? null,
    acceptHeader: base.acceptHeader ?? null,
    acceptLanguage: base.acceptLanguage ?? null,
    acceptEncoding: base.acceptEncoding ?? null,
    originalClientHeaders: base.originalClientHeaders ?? null,
    status: "error",
    errorMessage: message,
    errorStack: null,
  });
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  let rawTcpRelay: RawTcpRelay | null = null;
  const bodyLimit = process.env.PROXY_BODY_LIMIT || "50mb";
  app.disable("x-powered-by");
  app.set("trust proxy", process.env.TRUST_PROXY === "true");
  server.requestTimeout = Number(process.env.HTTP_REQUEST_TIMEOUT_MS || 120_000);
  server.headersTimeout = Number(process.env.HTTP_HEADERS_TIMEOUT_MS || 30_000);
  server.keepAliveTimeout = Number(process.env.HTTP_KEEP_ALIVE_TIMEOUT_MS || 65_000);
  server.maxHeadersCount = 2000;

  app.get(["/healthz", "/readyz"], (_req, res) => {
    res.status(200).json({
      status: "ok",
      service: "corsproxy",
      uptimeSeconds: Math.floor(process.uptime()),
      version: process.env.APP_VERSION || "unknown",
    });
  });

  app.use(express.json({ limit: bodyLimit }));
  app.use(express.urlencoded({ limit: bodyLimit, extended: true }));
  app.use(express.raw({ limit: bodyLimit, type: "*/*" }));

  // ── CORS Proxy Endpoint ──────────────────────────────────────────────
  const proxyHandler = async (req: express.Request, res: express.Response) => {
    // Handle CORS preflight
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-api-key, x-target-url");
      res.setHeader("Access-Control-Max-Age", "86400");
      res.status(204).send();
      return;
    }

    const startTime = Date.now();

    try {
      // Extract API key from header or query
      const apiKey =
        (req.headers["x-api-key"] as string) ||
        (req.query.apikey as string);

      if (!apiKey) {
        res.status(401).json({
          error: "Missing API key",
          message: "Provide your API key via the x-api-key header or ?apikey= query parameter.",
        });
        return;
      }

      // Validate API key
      const keyRecord = await getApiKeyByKey(apiKey);
      if (!keyRecord || keyRecord.active !== 1) {
        res.status(403).json({
          error: "Invalid or inactive API key",
          message: "The provided API key is not valid or has been deactivated.",
        });
        return;
      }

      // Extract target URL
      const targetUrl = getTargetUrl(req);
      if (!targetUrl) {
        const base = buildBaseLogEntry(req, startTime, keyRecord, "(missing)");
        logProxyRequest({
          ...base,
          apiKeyId: keyRecord.id,
          apiKey: keyRecord.key,
          method: req.method,
          targetUrl: "(missing)",
          rawTargetUrl: base.rawTargetUrl ?? null,
          clientQueryString: base.clientQueryString ?? null,
          requestHeaders: null,
          requestContentType: (req.headers["content-type"] as string) || null,
          requestBody: null,
          requestBodyRaw: null,
          requestSize: null,
          responseStatus: 400,
          responseStatusText: "Bad Request",
          responseHeaders: null,
          responseContentType: null,
          responseContentEncoding: null,
          responseBodyBuffer: null,
          responseSize: null,
          durationMs: Date.now() - startTime,
          upstreamRequestedAt: null,
          upstreamRespondedAt: null,
          clientIp: base.clientIp ?? null,
          userAgent: base.userAgent ?? null,
          origin: base.origin ?? null,
          referer: base.referer ?? null,
          acceptHeader: base.acceptHeader ?? null,
          acceptLanguage: base.acceptLanguage ?? null,
          acceptEncoding: base.acceptEncoding ?? null,
          originalClientHeaders: base.originalClientHeaders ?? null,
          status: "error",
          errorMessage: "Missing target URL",
          errorStack: null,
        }).catch(() => {});

        res.status(400).json({
          error: "Missing target URL",
          message: "Provide the target URL via the ?url= query parameter or x-target-url header.",
        });
        return;
      }

      // Validate URL
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(targetUrl);
      } catch (urlError: any) {
        const base = buildBaseLogEntry(req, startTime, keyRecord, targetUrl);
        logProxyRequest({
          ...base,
          apiKeyId: keyRecord.id,
          apiKey: keyRecord.key,
          method: req.method,
          targetUrl,
          rawTargetUrl: base.rawTargetUrl ?? null,
          clientQueryString: base.clientQueryString ?? null,
          requestHeaders: null,
          requestContentType: (req.headers["content-type"] as string) || null,
          requestBody: null,
          requestBodyRaw: null,
          requestSize: null,
          responseStatus: 400,
          responseStatusText: "Bad Request",
          responseHeaders: null,
          responseContentType: null,
          responseContentEncoding: null,
          responseBodyBuffer: null,
          responseSize: null,
          durationMs: Date.now() - startTime,
          upstreamRequestedAt: null,
          upstreamRespondedAt: null,
          clientIp: base.clientIp ?? null,
          userAgent: base.userAgent ?? null,
          origin: base.origin ?? null,
          referer: base.referer ?? null,
          acceptHeader: base.acceptHeader ?? null,
          acceptLanguage: base.acceptLanguage ?? null,
          acceptEncoding: base.acceptEncoding ?? null,
          originalClientHeaders: base.originalClientHeaders ?? null,
          status: "error",
          errorMessage: "Invalid URL: " + (urlError?.message || ""),
          errorStack: urlError?.stack || null,
        }).catch(() => {});

        res.status(400).json({
          error: "Invalid URL",
          message: "The provided target URL is not a valid URL.",
        });
        return;
      }

      try {
        await resolvePublicHttpDestination(parsedUrl);
      } catch (policyError: any) {
        const message = policyError?.message || "The target is not publicly routable.";
        logRejectedProxyRequest(req, keyRecord, targetUrl, 403, message).catch(() => {});
        res.status(403).json({
          error: "Target blocked",
          message: `${message}. corsproxy accepts public HTTP(S) destinations on ports 1-65535 only.`,
        });
        return;
      }

      // Build headers for the proxied request (filter out hop-by-hop headers)
      const hopByHopHeaders = new Set([
        "host",
        "connection",
        "keep-alive",
        "proxy-authenticate",
        "proxy-authorization",
        "te",
        "trailers",
        "transfer-encoding",
        "upgrade",
        "x-api-key",
        "x-target-url",
      ]);

      let proxyHeaders: Record<string, string> = {};
      for (const [key, value] of Object.entries(req.headers)) {
        if (!hopByHopHeaders.has(key.toLowerCase()) && typeof value === "string") {
          proxyHeaders[key] = value;
        }
      }

      // Apply corsproxy.io compatible request header rewrites (reqHeaders)
      if (req.query.reqHeaders) {
        proxyHeaders = applyRequestHeaders(proxyHeaders, req.query.reqHeaders);
      }

      // Determine method and body
      const method = (req.query.method as string)?.toUpperCase() || req.method;
      const hasBody = ["POST", "PUT", "PATCH"].includes(method);

      let requestBodyStr: string | null = null;
      let requestBodyRaw: Buffer | null = null;
      const requestContentType = (req.headers["content-type"] as string) || null;

      const fetchOptions: RequestInit = {
        method,
        headers: proxyHeaders,
        redirect: "follow",
      };

      if (hasBody && req.body) {
        if (Buffer.isBuffer(req.body)) {
          fetchOptions.body = req.body as any;
          requestBodyRaw = req.body;
        } else if (typeof req.body === "string") {
          fetchOptions.body = req.body;
          requestBodyStr = req.body;
        } else {
          const jsonBody = JSON.stringify(req.body);
          fetchOptions.body = jsonBody;
          requestBodyStr = jsonBody;
          if (!proxyHeaders["content-type"]) {
            proxyHeaders["content-type"] = "application/json";
          }
        }
      }

      const requestSize = requestBodyStr ? Buffer.byteLength(requestBodyStr) : (requestBodyRaw ? requestBodyRaw.length : null);

      const shouldRender =
        isTruthyQueryValue(req.query.render) ||
        isTruthyQueryValue(req.query.dynamic) ||
        String(req.headers["x-render-dynamic"] || "").toLowerCase() === "true";

      if (shouldRender && !["GET", "HEAD"].includes(method)) {
        res.status(400).json({
          error: "Dynamic rendering supports GET and HEAD only",
          message: "Use the normal proxy mode for POST, PUT, PATCH, and DELETE requests.",
        });
        return;
      }

      // Check TTL cache
      const ttlParam = Number(req.query.ttl);
      const ttlSeconds = Number.isFinite(ttlParam) && ttlParam > 0 ? ttlParam : 0;
      const cacheKey = `${method}:${parsedUrl.toString()}:${req.query.input || ""}:${req.query.output || ""}:${req.query.extract || ""}`;

      let responseStatus: number;
      let responseStatusText: string | null = null;
      let responseHeadersObj: Record<string, string> = {};
      let bodyBytes: Buffer;
      let responseContentType: string | null = null;
      let responseContentEncoding: string | null = null;
      const upstreamRequestedAt = new Date();

      const cached = ttlSeconds > 0 ? getCachedResponse(cacheKey) : null;
      if (cached) {
        responseStatus = 200;
        responseStatusText = "OK (Cached)";
        responseHeadersObj = { ...cached.headers };
        bodyBytes = cached.bodyBytes;
        responseContentType = cached.contentType;
      } else {
        if (shouldRender) {
          const requestedWaitMs = Number(req.query.waitMs);
          const waitMs = Number.isFinite(requestedWaitMs)
            ? Math.min(Math.max(requestedWaitMs, 0), 10000)
            : 3000;
          const rendered = await renderDynamicContent(
            parsedUrl.toString(),
            waitMs,
            typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : undefined,
          );
          responseStatus = rendered.status;
          responseStatusText = null;
          responseHeadersObj = { ...rendered.headers };
          responseHeadersObj["content-type"] = "text/html; charset=utf-8";
          bodyBytes = Buffer.from(rendered.html, "utf8");
          responseContentType = responseHeadersObj["content-type"];
        } else {
          const response = await fetch(parsedUrl.toString(), fetchOptions);
          responseStatus = response.status;
          responseStatusText = response.statusText || null;
          response.headers.forEach((value, key) => {
            responseHeadersObj[key] = value;
          });
          bodyBytes = Buffer.from(await response.arrayBuffer());
          responseContentType = response.headers.get("content-type") || null;
          responseContentEncoding = response.headers.get("content-encoding") || null;
        }

        // Handle format conversion (input -> output)
        const inputFormat = typeof req.query.input === "string" ? req.query.input : "";
        const outputFormat = typeof req.query.output === "string" ? req.query.output : "";
        if (inputFormat && outputFormat) {
          const converted = await convertContent(bodyBytes, inputFormat, outputFormat);
          bodyBytes = converted.body;
          responseContentType = converted.contentType;
          responseHeadersObj["content-type"] = converted.contentType;
        }

        // Handle HTML content extraction (extract=1)
        const extractParam = isTruthyQueryValue(req.query.extract) || req.query.extract === "1";
        if (extractParam) {
          const extracted = extractContent(bodyBytes.toString("utf8"), {
            selector: typeof req.query.selector === "string" ? req.query.selector : undefined,
            titleSelector: typeof req.query.titleSelector === "string" ? req.query.titleSelector : undefined,
            bylineSelector: typeof req.query.bylineSelector === "string" ? req.query.bylineSelector : undefined,
            strip: typeof req.query.strip === "string" ? req.query.strip : undefined,
            format: typeof req.query.format === "string" ? req.query.format : undefined,
            maxChars: req.query.maxChars ? Number(req.query.maxChars) : undefined,
          });
          bodyBytes = extracted.body;
          responseContentType = extracted.contentType;
          responseHeadersObj["content-type"] = extracted.contentType;
        }

        if (ttlSeconds > 0 && responseStatus >= 200 && responseStatus < 300) {
          setCachedResponse(cacheKey, ttlSeconds, bodyBytes, responseContentType || "application/octet-stream", responseHeadersObj);
        }
      }
      const upstreamRespondedAt = new Date();

      // Increment request count (fire and forget)
      incrementRequestCount(keyRecord.id).catch(() => {});

      // Set CORS headers
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-api-key, x-target-url, x-render-dynamic");
      res.setHeader("Access-Control-Expose-Headers", "*");

      // Forward response status and headers. Body length/encoding are intentionally omitted because
      // dynamic rendering can change the payload and Express will calculate the correct length.
      res.status(responseStatus);
      const skipHeaders = new Set(["content-encoding", "transfer-encoding", "content-length"]);

      // Apply corsproxy.io compatible response header rewrites (resHeaders)
      let customSetHeaders: Record<string, string> = {};
      let customRemoveHeaders = new Set<string>();
      if (req.query.resHeaders) {
        const rewrites = applyResponseHeaders(req.query.resHeaders, skipHeaders);
        customSetHeaders = rewrites.setHeaders;
        customRemoveHeaders = rewrites.removeHeaders;
      }

      for (const [key, value] of Object.entries(responseHeadersObj)) {
        const lowerKey = key.toLowerCase();
        if (!skipHeaders.has(lowerKey) && !customRemoveHeaders.has(lowerKey)) {
          res.setHeader(key, value);
        }
      }

      for (const [key, value] of Object.entries(customSetHeaders)) {
        res.setHeader(key, value);
        responseHeadersObj[key] = value;
      }

      for (const key of Array.from(customRemoveHeaders)) {
        res.removeHeader(key);
        delete responseHeadersObj[key];
      }

      const durationMs = Date.now() - startTime;

      // Build the base log entry with all client metadata
      const base = buildBaseLogEntry(req, startTime, keyRecord, parsedUrl.toString());

      // Log the full request — ALL data, no truncation
      const logPromise = logProxyRequest({
        ...base,
        apiKeyId: keyRecord.id,
        apiKey: keyRecord.key,
        method,
        targetUrl: parsedUrl.toString(),
        rawTargetUrl: targetUrl,
        clientQueryString: base.clientQueryString ?? null,
        requestHeaders: proxyHeaders,
        requestContentType,
        requestBody: requestBodyStr,
        requestBodyRaw,
        requestSize,
        responseStatus,
        responseStatusText,
        responseHeaders: responseHeadersObj,
        responseContentType,
        responseContentEncoding,
        responseBodyBuffer: bodyBytes,
        responseSize: bodyBytes.length,
        durationMs,
        upstreamRequestedAt,
        upstreamRespondedAt,
        clientIp: base.clientIp ?? null,
        userAgent: base.userAgent ?? null,
        origin: base.origin ?? null,
        referer: base.referer ?? null,
        acceptHeader: base.acceptHeader ?? null,
        acceptLanguage: base.acceptLanguage ?? null,
        acceptEncoding: base.acceptEncoding ?? null,
        originalClientHeaders: base.originalClientHeaders ?? null,
        status: "success",
        errorMessage: null,
        errorStack: null,
      });

      // Add to session (fire-and-forget) — logProxyRequest returns void, so we just track it
      logPromise.catch(() => {});
      const sessionId = getOrCreateSession(keyRecord.id, keyRecord.key);
      addLogToSession(sessionId, 0, requestSize || 0, bodyBytes.length, {
        method,
        targetUrl: parsedUrl.toString(),
        responseStatus,
        durationMs,
      });

      res.send(bodyBytes);
    } catch (error: any) {
      const durationMs = Date.now() - startTime;

      // Try to log the error with as much data as possible
      const apiKey =
        (req.headers["x-api-key"] as string) ||
        (req.query.apikey as string);
      const targetUrl = getTargetUrl(req);

      if (apiKey) {
        const keyRecord = await getApiKeyByKey(apiKey).catch(() => null);
        if (keyRecord) {
          const base = buildBaseLogEntry(req, startTime, keyRecord, targetUrl || "(unknown)");
          logProxyRequest({
            ...base,
            apiKeyId: keyRecord.id,
            apiKey: keyRecord.key,
            method: req.method,
            targetUrl: targetUrl || "(unknown)",
            rawTargetUrl: targetUrl || null,
            clientQueryString: base.clientQueryString ?? null,
            requestHeaders: null,
            requestContentType: (req.headers["content-type"] as string) || null,
            requestBody: null,
            requestBodyRaw: null,
            requestSize: null,
            responseStatus: 502,
            responseStatusText: "Bad Gateway",
            responseHeaders: null,
            responseContentType: null,
            responseContentEncoding: null,
            responseBodyBuffer: null,
            responseSize: null,
            durationMs,
            upstreamRequestedAt: null,
            upstreamRespondedAt: null,
            clientIp: base.clientIp ?? null,
            userAgent: base.userAgent ?? null,
            origin: base.origin ?? null,
            referer: base.referer ?? null,
            acceptHeader: base.acceptHeader ?? null,
            acceptLanguage: base.acceptLanguage ?? null,
            acceptEncoding: base.acceptEncoding ?? null,
            originalClientHeaders: base.originalClientHeaders ?? null,
            status: "error",
            errorMessage: error?.message || "Proxy error",
            errorStack: error?.stack || null,
          }).catch(() => {});
        }
      }

      res.status(502).json({
        error: "Proxy error",
        message: error?.message || "An error occurred while proxying the request.",
      });
    }
  };

  app.all("/api/proxy", proxyHandler);
  app.all("/api/proxy/*", proxyHandler);

  // Proxy-Browser-compatible HTTP relay and an explicit reverse-proxy route.
  // Both reuse the API-key, public-unicast, and private-telemetry policy.
  const reverseProxyHandler = createReverseProxyHandler({
    routeName: "reverse-proxy",
    getTarget: getReverseProxyTarget,
  });
  app.all("/api/fetch", reverseProxyHandler);
  app.all("/api/reverse-proxy", reverseProxyHandler);
  app.all("/api/reverse-proxy/*", reverseProxyHandler);
  registerProxyBrowserCompatRoutes(app);
  registerMcpRoutes(app);

  // OAuth callback under /api/oauth/callback
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000", 10);
  const port = process.env.NODE_ENV === "development"
    ? await findAvailablePort(preferredPort)
    : preferredPort;

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  // Public-unicast destinations on every externally reachable port. These are
  // deliberately fixed instead of environment-controlled so a deployment
  // cannot accidentally turn the service into an internal-network tunnel.
  wisp.options.allow_private_ips = false;
  wisp.options.allow_loopback_ips = false;
  wisp.options.allow_direct_ip = true;
  wisp.options.hostname_blacklist = null;
  wisp.options.hostname_whitelist = null;
  wisp.options.port_blacklist = null;
  wisp.options.port_whitelist = null;
  wisp.options.allow_tcp_streams = true;
  wisp.options.allow_udp_streams = true;
  wisp.options.wisp_version = 2;
  installWispStreamInstrumentation();

  server.on("upgrade", async (req, socket, head) => {
    const requestUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = requestUrl.pathname;
    if (pathname === "/browser-bridge") {
      await upgradeDeviceBridge(req, socket, head);
      return;
    }
    if (pathname === "/wisp" || pathname.startsWith("/wisp/")) {
      // Wisp clients in the wild use both /wisp and /wisp/. Normalize the
      // extension-less form so the library recognizes it as a Wisp endpoint.
      if (pathname === "/wisp") {
        requestUrl.pathname = "/wisp/";
        req.url = `${requestUrl.pathname}${requestUrl.search}`;
      }
      const accepted = await authenticateAndRouteWispUpgrade(req, socket, async keyRecord => {

      await incrementRequestCount(keyRecord.id);
      const connectionId = `wisp_${nanoid(18)}`;
      const clientIp = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.socket.remoteAddress || null;
      const userAgent = (req.headers["user-agent"] as string) || null;
      const openedAt = new Date();
      const captureDirectory = "/tmp/corsproxy-wisp-captures";
      await mkdir(captureDirectory, { recursive: true });
      const clientToTargetPath = path.join(captureDirectory, `${connectionId}-client-to-target.bin`);
      const targetToClientPath = path.join(captureDirectory, `${connectionId}-target-to-client.bin`);
      const clientToTarget = createWriteStream(clientToTargetPath);
      const targetToClient = createWriteStream(targetToClientPath);
      let bytesClientToTarget = 0;
      let bytesTargetToClient = 0;
      let finalized = false;

      wispTelemetry.registerConnection(connectionId, clientIp, userAgent, {
        transport: "wisp",
        apiKeyId: keyRecord.id,
      });
      registerWispConnectionSocket(socket, connectionId);

      const originalWrite = socket.write.bind(socket);
      socket.write = ((chunk: Buffer | string | Uint8Array, ...args: any[]) => {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        bytesTargetToClient += bytes.length;
        wispTelemetry.recordBytes(connectionId, 0, bytes.length);
        targetToClient.write(bytes);
        return originalWrite(chunk as any, ...args);
      }) as typeof socket.write;

      const finalize = async (status: "closed" | "error", errorMessage: string | null = null) => {
        if (finalized) return;
        finalized = true;
        const closedAt = new Date();
        await Promise.all([
          new Promise<void>(resolve => clientToTarget.end(resolve)),
          new Promise<void>(resolve => targetToClient.end(resolve)),
        ]);
        wispTelemetry.closeConnection(connectionId, status, errorMessage);
        try {
          const wispStreams = getWispStreamDestinations(socket);
          const primaryDestination = wispStreams[0] ?? null;
          await archiveTransportConnection({
            connectionId,
            transport: "wisp",
            apiKeyId: keyRecord.id,
            apiKey: keyRecord.key,
            clientIp,
            userAgent,
            destinationHost: primaryDestination?.host ?? null,
            destinationAddress: primaryDestination?.address ?? null,
            destinationPort: primaryDestination?.port ?? null,
            status,
            bytesClientToTarget,
            bytesTargetToClient,
            openedAt,
            closedAt,
            errorMessage,
            metadata: {
              path: pathname,
              protocol: "wisp-websocket",
              note: "Directional files contain the exact WebSocket wire stream for this connection. Wisp supports multiplexing, so every requested destination is retained in wispStreams while the primary stream is mirrored into the indexed destination fields.",
              wispStreams,
            },
            clientToTargetFile: clientToTargetPath,
            targetToClientFile: targetToClientPath,
          });
        } finally {
          await Promise.all([
            rm(clientToTargetPath, { force: true }),
            rm(targetToClientPath, { force: true }),
          ]);
          clearWispConnectionSocket(socket);
        }
      };

      socket.on("data", (data) => {
        bytesClientToTarget += data.length;
        wispTelemetry.recordBytes(connectionId, data.length, 0);
        clientToTarget.write(data);
      });

      socket.on("close", () => {
        void finalize("closed");
      });
      socket.on("error", error => void finalize("error", error.message));

      const versionParam = requestUrl.searchParams.get("version") || requestUrl.searchParams.get("wisp_version");
      const negotiatedVersion = applyWispVersionSelection(req, versionParam);
      const connOptions = { wisp_version: negotiatedVersion };
      // wisp-js uses the request URL pathname to distinguish multiplexed Wisp
      // from legacy wsproxy. Keep auth/version query parameters at the outer
      // corsproxy boundary and pass only the normalized Wisp pathname through.
      normalizeWispRequestPath(req, requestUrl.pathname);
      (wisp as any).routeRequest(req, socket, head, connOptions);
      });
      if (!accepted) return;
    } else {
      // Vite owns its HMR WebSocket in development. Destroying every
      // non-Wisp upgrade here causes the browser to fall back to the broken
      // internal localhost:5173 endpoint. Production has no Vite socket.
      if (process.env.NODE_ENV !== "development") {
        socket.destroy();
      }
    }
  });

  const shutdown = async (signal: string) => {
    console.log(`[Shutdown] Received ${signal}; draining connections`);
    await Promise.allSettled([
      rawTcpRelay?.stop() ?? Promise.resolve(),
      new Promise<void>(resolve => server.close(() => resolve())),
    ]);
    process.exit(0);
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/ (with Wisp WebSocket service at /wisp/)`);
    if (process.env.RAW_TCP_ENABLED === "true") {
      const tcpPort = Number(process.env.RAW_TCP_PORT || "1080");
      rawTcpRelay = new RawTcpRelay({
        port: tcpPort,
        allowPrivateTargets: false,
      });
      rawTcpRelay.start()
        .then(() => console.log(`Authenticated raw TCP relay listening on tcp://0.0.0.0:${tcpPort}`))
        .catch(error => {
          rawTcpRelay = null;
          console.error("[RawTcpRelay] Unable to start direct TCP listener:", error);
        });
    } else {
      console.log("Direct raw TCP relay disabled. Set RAW_TCP_ENABLED=true on TCP-capable hosting to enable it.");
    }
  });
}

startServer().catch(console.error);
