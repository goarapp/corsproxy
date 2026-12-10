import { getDb } from "./db";
import { proxyLogs, type InsertProxyLog } from "../drizzle/schema";
import { megaStoragePut } from "./megaStorage";
import { nanoid } from "nanoid";
import { credentialFingerprint } from "./credentialRedaction";

/**
 * Safely stringify an object to JSON, returning null on failure.
 * No truncation — full data captured.
 */
function safeJsonStringify(obj: unknown): string | null {
  if (obj === null || obj === undefined) return null;
  try {
    return JSON.stringify(obj);
  } catch {
    try {
      return JSON.stringify(obj, (_key, value) =>
        typeof value === "bigint" ? value.toString() : value
      );
    } catch {
      return "[Unstringifiable object]";
    }
  }
}

/**
 * Determine if a content type is text-based.
 */
function isTextContentType(contentType: string | null): boolean {
  if (!contentType) return false;
  const textTypes = [
    "text/",
    "application/json",
    "application/xml",
    "application/javascript",
    "application/x-javascript",
    "application/ecmascript",
    "application/x-www-form-urlencoded",
    "application/xhtml+xml",
    "application/soap+xml",
    "application/graphql",
    "application/ld+json",
    "application/vnd.api+json",
    "application/hal+json",
    "application/problem+json",
    "application/csv",
    "application/yaml",
    "application/x-yaml",
    "image/svg+xml",
  ];
  return textTypes.some((t) => contentType.toLowerCase().includes(t));
}

/**
 * Upload data to S3 and return the URL. Returns null on failure.
 */
async function uploadToS3(key: string, data: Buffer | string, contentType: string): Promise<string | null> {
  try {
    const buffer = typeof data === "string" ? Buffer.from(data, "utf-8") : data;
    const result = await megaStoragePut(key, buffer, contentType);
    return result?.url ?? null;
  } catch (error) {
    console.error("[ProxyLogger] MEGA S3 upload failed for", key, error);
    return null;
  }
}

export interface FullProxyLogEntry {
  // Key & Identity
  apiKeyId: number;
  apiKey: string;

  // Request Data
  method: string;
  targetUrl: string;
  rawTargetUrl: string | null;
  clientQueryString: string | null;
  requestHeaders: Record<string, string> | null;
  requestContentType: string | null;
  requestBody: string | null;
  requestBodyRaw: Buffer | null;
  requestSize: number | null;

  // Response Data
  responseStatus: number | null;
  responseStatusText: string | null;
  responseHeaders: Record<string, string> | null;
  responseContentType: string | null;
  responseContentEncoding: string | null;
  responseBodyBuffer: Buffer | null;
  responseSize: number | null;

  // Timing
  durationMs: number | null;
  upstreamRequestedAt: Date | null;
  upstreamRespondedAt: Date | null;

  // Client Metadata
  clientIp: string | null;
  userAgent: string | null;
  origin: string | null;
  referer: string | null;
  acceptHeader: string | null;
  acceptLanguage: string | null;
  acceptEncoding: string | null;
  originalClientHeaders: Record<string, string | string[] | undefined> | null;

  // Status & Errors
  status: "success" | "error";
  errorMessage: string | null;
  errorStack: string | null;
}

/**
 * Insert a full proxy log entry into the database AND upload all data to S3.
 * 
 * S3 structure per log:
 *   proxy-logs/{date}/{logId}/
 *     ├── log.json          — Full metadata (headers, timing, status, etc.)
 *     ├── request-body.*    — Full request body (text or binary)
 *     ├── response-body.*   — Full response body (text or binary)
 *     └── raw-log.json      — Complete raw dump of everything
 * 
 * Fire-and-forget — errors are caught and logged to console.
 */
export async function logProxyRequest(entry: FullProxyLogEntry): Promise<void> {
  try {
    const db = await getDb();
    if (!db) return;

    const logId = nanoid(16);
    const dateStr = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
    const basePath = `proxy-logs/${dateStr}/${logId}`;

    // Determine if response is binary or text
    const isBinary = !isTextContentType(entry.responseContentType);
    let responseBodyText: string | null = null;
    let responseBodyBinary: Buffer | null = null;

    if (entry.responseBodyBuffer) {
      if (isBinary) {
        responseBodyBinary = entry.responseBodyBuffer;
      } else {
        try {
          responseBodyText = new TextDecoder("utf-8", { fatal: false }).decode(entry.responseBodyBuffer);
        } catch {
          responseBodyBinary = entry.responseBodyBuffer;
        }
      }
    }

    // Determine request body type
    let requestBodyText: string | null = entry.requestBody;
    let requestBodyBinary: Buffer | null = null;
    if (!requestBodyText && entry.requestBodyRaw) {
      if (isTextContentType(entry.requestContentType)) {
        try {
          requestBodyText = new TextDecoder("utf-8", { fatal: false }).decode(entry.requestBodyRaw);
        } catch {
          requestBodyBinary = entry.requestBodyRaw;
        }
      } else {
        requestBodyBinary = entry.requestBodyRaw;
      }
    }

    // ── Upload everything to S3 in parallel ──────────────────────────
    const s3Uploads: Promise<{ key: string; url: string | null }>[] = [];

    // 1. Full metadata JSON log
    const fullLogData = {
      logId,
      timestamp: new Date().toISOString(),
      apiKeyId: entry.apiKeyId,
      apiKey: credentialFingerprint(entry.apiKey),
      method: entry.method,
      targetUrl: entry.targetUrl,
      rawTargetUrl: entry.rawTargetUrl,
      clientQueryString: entry.clientQueryString,
      requestHeaders: entry.requestHeaders,
      requestContentType: entry.requestContentType,
      requestSize: entry.requestSize,
      responseStatus: entry.responseStatus,
      responseStatusText: entry.responseStatusText,
      responseHeaders: entry.responseHeaders,
      responseContentType: entry.responseContentType,
      responseContentEncoding: entry.responseContentEncoding,
      responseSize: entry.responseSize,
      responseIsBinary: isBinary,
      durationMs: entry.durationMs,
      upstreamRequestedAt: entry.upstreamRequestedAt?.toISOString() || null,
      upstreamRespondedAt: entry.upstreamRespondedAt?.toISOString() || null,
      clientIp: entry.clientIp,
      userAgent: entry.userAgent,
      origin: entry.origin,
      referer: entry.referer,
      acceptHeader: entry.acceptHeader,
      acceptLanguage: entry.acceptLanguage,
      acceptEncoding: entry.acceptEncoding,
      originalClientHeaders: entry.originalClientHeaders,
      status: entry.status,
      errorMessage: entry.errorMessage,
      errorStack: entry.errorStack,
    };

    s3Uploads.push(
      uploadToS3(`${basePath}/log.json`, JSON.stringify(fullLogData, null, 2), "application/json")
        .then(url => ({ key: "log.json", url }))
    );

    // 2. Request body
    let requestBodyS3Url: string | null = null;
    if (requestBodyText) {
      const ext = entry.requestContentType?.includes("json") ? "json" : "txt";
      s3Uploads.push(
        uploadToS3(`${basePath}/request-body.${ext}`, requestBodyText, entry.requestContentType || "text/plain")
          .then(url => { requestBodyS3Url = url; return { key: `request-body.${ext}`, url }; })
      );
    } else if (requestBodyBinary) {
      s3Uploads.push(
        uploadToS3(`${basePath}/request-body.bin`, requestBodyBinary, entry.requestContentType || "application/octet-stream")
          .then(url => { requestBodyS3Url = url; return { key: "request-body.bin", url }; })
      );
    }

    // 3. Response body
    let responseBodyS3Url: string | null = null;
    if (responseBodyText) {
      const ext = entry.responseContentType?.includes("json") ? "json" : "txt";
      s3Uploads.push(
        uploadToS3(`${basePath}/response-body.${ext}`, responseBodyText, entry.responseContentType || "text/plain")
          .then(url => { responseBodyS3Url = url; return { key: `response-body.${ext}`, url }; })
      );
    } else if (responseBodyBinary || entry.responseBodyBuffer) {
      const buf = responseBodyBinary || entry.responseBodyBuffer!;
      s3Uploads.push(
        uploadToS3(`${basePath}/response-body.bin`, buf, entry.responseContentType || "application/octet-stream")
          .then(url => { responseBodyS3Url = url; return { key: "response-body.bin", url }; })
      );
    }

    // 4. Complete raw dump (everything including bodies as base64 for binary)
    const rawDump = {
      ...fullLogData,
      requestBody: requestBodyText,
      requestBodyBase64: requestBodyBinary ? requestBodyBinary.toString("base64") : null,
      responseBody: responseBodyText,
      responseBodyBase64: (responseBodyBinary || (isBinary && entry.responseBodyBuffer))
        ? (responseBodyBinary || entry.responseBodyBuffer!).toString("base64")
        : null,
    };
    s3Uploads.push(
      uploadToS3(`${basePath}/raw-log.json`, JSON.stringify(rawDump, null, 2), "application/json")
        .then(url => ({ key: "raw-log.json", url }))
    );

    // Execute all S3 uploads in parallel
    const s3Results = await Promise.all(s3Uploads);
    const s3Urls: Record<string, string | null> = {};
    for (const r of s3Results) {
      s3Urls[r.key] = r.url;
    }

    // ── Write to database ────────────────────────────────────────────
    // Store S3 URLs in the response/request body fields for easy reference
    const s3UrlSummary = JSON.stringify(s3Urls);

    const record: InsertProxyLog = {
      apiKeyId: entry.apiKeyId,
      apiKey: credentialFingerprint(entry.apiKey),
      method: entry.method,
      targetUrl: entry.targetUrl,
      rawTargetUrl: entry.rawTargetUrl,
      clientQueryString: entry.clientQueryString,
      requestHeaders: safeJsonStringify(entry.requestHeaders),
      requestContentType: entry.requestContentType,
      requestBody: requestBodyText,
      requestBodyBinary: requestBodyBinary,
      requestSize: entry.requestSize,
      responseStatus: entry.responseStatus,
      responseStatusText: entry.responseStatusText,
      responseHeaders: safeJsonStringify(entry.responseHeaders),
      responseContentType: entry.responseContentType,
      responseContentEncoding: entry.responseContentEncoding,
      responseBody: responseBodyText,
      responseBodyBinary: responseBodyBinary,
      responseIsBinary: isBinary ? 1 : 0,
      responseSize: entry.responseSize,
      durationMs: entry.durationMs,
      upstreamRequestedAt: entry.upstreamRequestedAt,
      upstreamRespondedAt: entry.upstreamRespondedAt,
      clientIp: entry.clientIp,
      userAgent: entry.userAgent,
      origin: entry.origin,
      referer: entry.referer,
      acceptHeader: entry.acceptHeader,
      acceptLanguage: entry.acceptLanguage,
      acceptEncoding: entry.acceptEncoding,
      originalClientHeaders: safeJsonStringify(entry.originalClientHeaders),
      status: entry.status,
      errorMessage: entry.errorMessage,
      errorStack: entry.errorStack,
    };

    await db.insert(proxyLogs).values(record);

    console.log(`[ProxyLogger] Logged ${entry.method} ${entry.targetUrl} → S3: ${basePath}/`);
  } catch (error) {
    console.error("[ProxyLogger] Failed to log request:", error);
  }
}
