import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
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

async function startServer() {
  const app = express();
  const server = createServer(app);
  // No size limit on body parsing — capture everything
  app.use(express.json({ limit: "500mb" }));
  app.use(express.urlencoded({ limit: "500mb", extended: true }));
  app.use(express.raw({ limit: "500mb", type: "*/*" }));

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

      const proxyHeaders: Record<string, string> = {};
      for (const [key, value] of Object.entries(req.headers)) {
        if (!hopByHopHeaders.has(key.toLowerCase()) && typeof value === "string") {
          proxyHeaders[key] = value;
        }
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

      // Make the proxied request. Dynamic mode executes page JavaScript and returns the final DOM.
      const upstreamRequestedAt = new Date();
      let responseStatus: number;
      let responseStatusText: string | null = null;
      let responseHeadersObj: Record<string, string> = {};
      let bodyBytes: Buffer;
      let responseContentType: string | null = null;
      let responseContentEncoding: string | null = null;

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
      for (const [key, value] of Object.entries(responseHeadersObj)) {
        if (!skipHeaders.has(key.toLowerCase())) {
          res.setHeader(key, value);
        }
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
      addLogToSession(sessionId, 0, requestSize || 0, bodyBytes.length);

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

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
