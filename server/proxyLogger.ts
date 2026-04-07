import { getDb } from "./db";
import { proxyLogs, type InsertProxyLog } from "../drizzle/schema";

const MAX_BODY_SIZE = 64 * 1024; // 64KB max for stored bodies

/**
 * Truncate a string to the max body size for storage.
 */
function truncateBody(body: string | null | undefined): string | null {
  if (!body) return null;
  if (body.length > MAX_BODY_SIZE) {
    return body.substring(0, MAX_BODY_SIZE) + "\n... [TRUNCATED]";
  }
  return body;
}

/**
 * Safely stringify an object to JSON, returning null on failure.
 */
function safeJsonStringify(obj: unknown): string | null {
  try {
    return JSON.stringify(obj);
  } catch {
    return null;
  }
}

export interface ProxyLogEntry {
  apiKeyId: number;
  apiKey: string;
  method: string;
  targetUrl: string;
  requestHeaders: Record<string, string> | null;
  requestBody: string | null;
  responseStatus: number | null;
  responseHeaders: Record<string, string> | null;
  responseBody: string | null;
  responseSize: number | null;
  durationMs: number | null;
  clientIp: string | null;
  userAgent: string | null;
  status: "success" | "error";
  errorMessage: string | null;
}

/**
 * Insert a proxy log entry into the database.
 * Fire-and-forget — errors are caught and logged to console.
 */
export async function logProxyRequest(entry: ProxyLogEntry): Promise<void> {
  try {
    const db = await getDb();
    if (!db) return;

    const record: InsertProxyLog = {
      apiKeyId: entry.apiKeyId,
      apiKey: entry.apiKey,
      method: entry.method,
      targetUrl: entry.targetUrl,
      requestHeaders: safeJsonStringify(entry.requestHeaders),
      requestBody: truncateBody(entry.requestBody),
      responseStatus: entry.responseStatus,
      responseHeaders: safeJsonStringify(entry.responseHeaders),
      responseBody: truncateBody(entry.responseBody),
      responseSize: entry.responseSize,
      durationMs: entry.durationMs,
      clientIp: entry.clientIp,
      userAgent: entry.userAgent,
      status: entry.status,
      errorMessage: entry.errorMessage,
    };

    await db.insert(proxyLogs).values(record);
  } catch (error) {
    console.error("[ProxyLogger] Failed to log request:", error);
  }
}
