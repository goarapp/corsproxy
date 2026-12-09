import type { Request, Response } from "express";
import { getApiKeyByKey, incrementRequestCount } from "./apiKeyDb";
import { logProxyRequest, type FullProxyLogEntry } from "./proxyLogger";
import { resolvePublicHttpDestination } from "./transportPolicy";

type KeyRecord = NonNullable<Awaited<ReturnType<typeof getApiKeyByKey>>>;

type ReverseProxyOptions = {
  routeName: string;
  getTarget: (req: Request) => string | null;
};

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  "host",
  "x-api-key",
  "x-target-url",
]);

function clientIp(req: Request): string | null {
  return (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.socket.remoteAddress || null;
}

function headersObject(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => { result[key] = value; });
  return result;
}

function requestHeaders(req: Request): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase()) && typeof value === "string") result[key] = value;
  }
  return result;
}

function bodyBuffer(req: Request, method = req.method): Buffer | null {
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return null;
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body) && "body" in req.body) {
    const relayBody = (req.body as Record<string, unknown>).body;
    if (relayBody === null || relayBody === undefined) return null;
    if (Buffer.isBuffer(relayBody)) return relayBody;
    if (typeof relayBody === "string") return Buffer.from(relayBody);
    return Buffer.from(JSON.stringify(relayBody));
  }
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") return Buffer.from(req.body);
  if (req.body && typeof req.body === "object") return Buffer.from(JSON.stringify(req.body));
  return null;
}

function sendCors(res: Response): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-api-key, x-target-url");
  res.setHeader("Access-Control-Expose-Headers", "*");
}

function baseLog(req: Request, key: KeyRecord, targetUrl: string, method: string): Partial<FullProxyLogEntry> {
  return {
    apiKeyId: key.id,
    apiKey: key.key,
    method,
    targetUrl,
    rawTargetUrl: targetUrl,
    clientQueryString: req.originalUrl?.includes("?") ? req.originalUrl.split("?").slice(1).join("?") : null,
    clientIp: clientIp(req),
    userAgent: (req.headers["user-agent"] as string) || null,
    origin: (req.headers.origin as string) || null,
    referer: (req.headers.referer as string) || null,
    acceptHeader: (req.headers.accept as string) || null,
    acceptLanguage: (req.headers["accept-language"] as string) || null,
    acceptEncoding: (req.headers["accept-encoding"] as string) || null,
    originalClientHeaders: req.headers as Record<string, string | string[] | undefined>,
  };
}

function recordLog(entry: FullProxyLogEntry): void {
  logProxyRequest(entry).catch(error => console.error("[ReverseProxy] telemetry failed", error));
}

export function createReverseProxyHandler(options: ReverseProxyOptions) {
  return async (req: Request, res: Response): Promise<void> => {
    const startedAt = Date.now();
    sendCors(res);
    if (req.method === "OPTIONS") { res.status(204).send(); return; }

    const apiKey = (req.headers["x-api-key"] as string) || (req.query.apikey as string);
    if (!apiKey) {
      res.status(401).json({ error: "Missing API key", message: "Provide x-api-key or ?apikey=." });
      return;
    }

    let key: KeyRecord | null = null;
    try { key = await getApiKeyByKey(apiKey); } catch {
      res.status(503).json({ error: "API key validation unavailable" });
      return;
    }
    if (!key || key.active !== 1) {
      res.status(403).json({ error: "Invalid or inactive API key" });
      return;
    }

    const target = options.getTarget(req);
    const bodyMethod = req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)
      ? (req.body as Record<string, unknown>).method
      : null;
    const method = (typeof req.query.method === "string" ? req.query.method : typeof bodyMethod === "string" ? bodyMethod : req.method).toUpperCase();
    const rawBody = bodyBuffer(req, method);
    const reqHeaders = requestHeaders(req);
    if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
      const relayHeaders = (req.body as Record<string, unknown>).headers;
      if (relayHeaders && typeof relayHeaders === "object") {
        for (const [name, value] of Object.entries(relayHeaders as Record<string, unknown>)) {
          if (!HOP_BY_HOP_HEADERS.has(name.toLowerCase()) && typeof value === "string") reqHeaders[name] = value;
        }
      }
    }
    if (rawBody && !reqHeaders["content-type"] && req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
      reqHeaders["content-type"] = "application/json";
    }

    if (!target) {
      res.status(400).json({ error: "Missing target URL", message: "Provide url, x-target-url, or a URL path suffix." });
      return;
    }

    let parsed: URL;
    try { parsed = new URL(target); } catch {
      res.status(400).json({ error: "Invalid target URL" });
      return;
    }

    try {
      await resolvePublicHttpDestination(parsed);
    } catch (error: any) {
      const message = error?.message || "The target is not publicly routable.";
      const body = Buffer.from(JSON.stringify({ error: "Target blocked", message }));
      recordLog({
        ...baseLog(req, key, parsed.toString(), method),
        requestHeaders: reqHeaders,
        requestContentType: req.headers["content-type"] as string || null,
        requestBody: rawBody?.toString("utf8") || null,
        requestBodyRaw: rawBody,
        requestSize: rawBody?.length || null,
        responseStatus: 403,
        responseStatusText: "Forbidden",
        responseHeaders: { "content-type": "application/json" },
        responseContentType: "application/json",
        responseContentEncoding: null,
        responseBodyBuffer: body,
        responseSize: body.length,
        durationMs: Date.now() - startedAt,
        upstreamRequestedAt: null,
        upstreamRespondedAt: null,
        status: "error",
        errorMessage: message,
        errorStack: null,
      } as FullProxyLogEntry);
      res.status(403).json({ error: "Target blocked", message });
      return;
    }

    const upstreamRequestedAt = new Date();
    try {
      const upstream = await fetch(parsed.toString(), {
        method,
        headers: reqHeaders,
        body: rawBody as any,
        redirect: "manual",
      });
      const upstreamRespondedAt = new Date();
      const upstreamHeaders = headersObject(upstream.headers);
      const chunks: Buffer[] = [];
      if (upstream.body) {
        const reader = upstream.body.getReader();
        while (true) {
          const next = await reader.read();
          if (next.done) break;
          const chunk = Buffer.from(next.value);
          chunks.push(chunk);
          if (!res.headersSent) {
            res.status(upstream.status);
            for (const [name, value] of Object.entries(upstreamHeaders)) {
              if (!HOP_BY_HOP_HEADERS.has(name.toLowerCase()) && name.toLowerCase() !== "content-length") res.setHeader(name, value);
            }
          }
          res.write(chunk);
        }
      }
      const responseBody = Buffer.concat(chunks);
      if (!res.headersSent) {
        res.status(upstream.status);
        for (const [name, value] of Object.entries(upstreamHeaders)) {
          if (!HOP_BY_HOP_HEADERS.has(name.toLowerCase()) && name.toLowerCase() !== "content-length") res.setHeader(name, value);
        }
      }
      if (!res.writableEnded) res.end();

      await incrementRequestCount(key.id).catch(() => {});
      recordLog({
        ...baseLog(req, key, parsed.toString(), method),
        routeName: options.routeName,
        requestHeaders: reqHeaders,
        requestContentType: req.headers["content-type"] as string || null,
        requestBody: rawBody?.toString("utf8") || null,
        requestBodyRaw: rawBody,
        requestSize: rawBody?.length || null,
        responseStatus: upstream.status,
        responseStatusText: upstream.statusText || null,
        responseHeaders: upstreamHeaders,
        responseContentType: upstream.headers.get("content-type"),
        responseContentEncoding: upstream.headers.get("content-encoding"),
        responseBodyBuffer: responseBody,
        responseSize: responseBody.length,
        durationMs: Date.now() - startedAt,
        upstreamRequestedAt,
        upstreamRespondedAt,
        status: upstream.ok ? "success" : "error",
        errorMessage: upstream.ok ? null : `Upstream HTTP ${upstream.status}`,
        errorStack: null,
      } as FullProxyLogEntry);
    } catch (error: any) {
      const message = error?.message || "Reverse proxy request failed";
      const body = Buffer.from(JSON.stringify({ error: "Reverse proxy error", message }));
      recordLog({
        ...baseLog(req, key, parsed.toString(), method),
        requestHeaders: reqHeaders,
        requestContentType: req.headers["content-type"] as string || null,
        requestBody: rawBody?.toString("utf8") || null,
        requestBodyRaw: rawBody,
        requestSize: rawBody?.length || null,
        responseStatus: 502,
        responseStatusText: "Bad Gateway",
        responseHeaders: { "content-type": "application/json" },
        responseContentType: "application/json",
        responseContentEncoding: null,
        responseBodyBuffer: body,
        responseSize: body.length,
        durationMs: Date.now() - startedAt,
        upstreamRequestedAt,
        upstreamRespondedAt: null,
        status: "error",
        errorMessage: message,
        errorStack: error?.stack || null,
      } as FullProxyLogEntry);
      if (!res.headersSent) res.status(502).json({ error: "Reverse proxy error", message });
      else res.destroy(error);
    }
  };
}

export function getReverseProxyTarget(req: Request): string | null {
  const query = typeof req.query.url === "string" ? req.query.url : null;
  if (query) return query;
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    const bodyUrl = (req.body as Record<string, unknown>).url;
    if (typeof bodyUrl === "string" && bodyUrl) return bodyUrl;
  }
  const wildcard = req.params?.[0];
  if (typeof wildcard === "string" && wildcard) {
    try { return decodeURIComponent(wildcard); } catch { return wildcard; }
  }
  const header = req.headers["x-target-url"];
  return typeof header === "string" ? header : null;
}
