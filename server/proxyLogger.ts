import { getDb } from "./db";
import { proxyLogs, type InsertProxyLog } from "../drizzle/schema";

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
 * Insert a full proxy log entry into the database.
 * Captures ALL data — no truncation, no filtering.
 * Fire-and-forget — errors are caught and logged to console.
 */
export async function logProxyRequest(entry: FullProxyLogEntry): Promise<void> {
  try {
    const db = await getDb();
    if (!db) return;

    // Determine if response is binary or text
    const isBinary = !isTextContentType(entry.responseContentType);
    let responseBodyText: string | null = null;
    let responseBodyBinary: Buffer | null = null;

    if (entry.responseBodyBuffer) {
      if (isBinary) {
        // Store binary as-is in LONGBLOB
        responseBodyBinary = entry.responseBodyBuffer;
        responseBodyText = null;
      } else {
        // Store text content as full string — no truncation
        try {
          responseBodyText = new TextDecoder("utf-8", { fatal: false }).decode(entry.responseBodyBuffer);
        } catch {
          // If text decode fails, store as binary
          responseBodyBinary = entry.responseBodyBuffer;
          responseBodyText = null;
        }
      }
    }

    // Determine if request body is binary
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

    const record: InsertProxyLog = {
      // Key & Identity
      apiKeyId: entry.apiKeyId,
      apiKey: entry.apiKey,

      // Request Data
      method: entry.method,
      targetUrl: entry.targetUrl,
      rawTargetUrl: entry.rawTargetUrl,
      clientQueryString: entry.clientQueryString,
      requestHeaders: safeJsonStringify(entry.requestHeaders),
      requestContentType: entry.requestContentType,
      requestBody: requestBodyText,
      requestBodyBinary: requestBodyBinary,
      requestSize: entry.requestSize,

      // Response Data
      responseStatus: entry.responseStatus,
      responseStatusText: entry.responseStatusText,
      responseHeaders: safeJsonStringify(entry.responseHeaders),
      responseContentType: entry.responseContentType,
      responseContentEncoding: entry.responseContentEncoding,
      responseBody: responseBodyText,
      responseBodyBinary: responseBodyBinary,
      responseIsBinary: isBinary ? 1 : 0,
      responseSize: entry.responseSize,

      // Timing
      durationMs: entry.durationMs,
      upstreamRequestedAt: entry.upstreamRequestedAt,
      upstreamRespondedAt: entry.upstreamRespondedAt,

      // Client Metadata
      clientIp: entry.clientIp,
      userAgent: entry.userAgent,
      origin: entry.origin,
      referer: entry.referer,
      acceptHeader: entry.acceptHeader,
      acceptLanguage: entry.acceptLanguage,
      acceptEncoding: entry.acceptEncoding,
      originalClientHeaders: safeJsonStringify(entry.originalClientHeaders),

      // Status & Errors
      status: entry.status,
      errorMessage: entry.errorMessage,
      errorStack: entry.errorStack,
    };

    await db.insert(proxyLogs).values(record);
  } catch (error) {
    console.error("[ProxyLogger] Failed to log request:", error);
  }
}
