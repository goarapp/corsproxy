import { nanoid } from "nanoid";
import { getDb } from "./db";
import { proxySessions, type InsertProxySession } from "../drizzle/schema";
import { megaStoragePut } from "./megaStorage";
import { credentialFingerprint } from "./credentialRedaction";

const SESSION_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
const activeSessions = new Map<string, SessionData>();
const sessionTimeouts = new Map<string, NodeJS.Timeout>();

interface SessionEventSummary {
  method: string;
  targetUrl: string;
  responseStatus: number | null;
  durationMs: number | null;
  requestSize: number | null;
  responseSize: number | null;
  timestamp: string;
}

interface SessionData {
  sessionId: string;
  apiKeyId: number;
  apiKey: string;
  logIds: number[];
  events: SessionEventSummary[];
  totalRequestBytes: number;
  totalResponseBytes: number;
  startedAt: Date;
  lastActivityAt: Date;
}

/**
 * Get or create a session for an API key.
 */
export function getOrCreateSession(apiKeyId: number, apiKey: string): string {
  const now = new Date();

  // Check if session already exists for this API key
  for (const [sessionId, session] of Array.from(activeSessions.entries())) {
    if (session.apiKey === apiKey) {
      session.lastActivityAt = now;
      // Reset timeout
      if (sessionTimeouts.has(sessionId)) {
        clearTimeout(sessionTimeouts.get(sessionId)!);
      }
      sessionTimeouts.set(sessionId, setTimeout(() => flushSessionAsync(sessionId), SESSION_TIMEOUT_MS));
      return sessionId;
    }
  }

  // Create new session
  const sessionId = `sess_${nanoid(32)}`;
  activeSessions.set(sessionId, {
    sessionId,
    apiKeyId,
    apiKey,
    logIds: [],
    events: [],
    totalRequestBytes: 0,
    totalResponseBytes: 0,
    startedAt: now,
    lastActivityAt: now,
  });

  // Set timeout to auto-flush
  sessionTimeouts.set(sessionId, setTimeout(() => flushSessionAsync(sessionId), SESSION_TIMEOUT_MS));

  return sessionId;
}

/**
 * Add a log ID to a session.
 */
export function addLogToSession(
  sessionId: string,
  logId: number,
  requestSize: number,
  responseSize: number,
  eventDetail?: {
    method: string;
    targetUrl: string;
    responseStatus: number | null;
    durationMs: number | null;
  },
): void {
  const session = activeSessions.get(sessionId);
  if (!session) return;

  session.logIds.push(logId);
  session.totalRequestBytes += requestSize || 0;
  session.totalResponseBytes += responseSize || 0;
  session.lastActivityAt = new Date();
  if (eventDetail) {
    session.events.push({
      method: eventDetail.method,
      targetUrl: eventDetail.targetUrl,
      responseStatus: eventDetail.responseStatus,
      durationMs: eventDetail.durationMs,
      requestSize: requestSize || 0,
      responseSize: responseSize || 0,
      timestamp: new Date().toISOString(),
    });
  }

  // Reset timeout
  if (sessionTimeouts.has(sessionId)) {
    clearTimeout(sessionTimeouts.get(sessionId)!);
  }
  sessionTimeouts.set(sessionId, setTimeout(() => flushSessionAsync(sessionId), SESSION_TIMEOUT_MS));
}

/**
 * Async flush (fire and forget) — doesn't block the proxy.
 */
function flushSessionAsync(sessionId: string): void {
  flushSession(sessionId).catch((error) => {
    console.error(`[SessionManager] Error flushing session ${sessionId}:`, error);
  });
}

/**
 * Flush a session to database and S3.
 */
async function flushSession(sessionId: string): Promise<void> {
  const session = activeSessions.get(sessionId);
  if (!session || session.logIds.length === 0) {
    activeSessions.delete(sessionId);
    if (sessionTimeouts.has(sessionId)) {
      clearTimeout(sessionTimeouts.get(sessionId)!);
      sessionTimeouts.delete(sessionId);
    }
    return;
  }

  try {
    const db = await getDb();
    if (!db) {
      console.error("[SessionManager] Database not available");
      return;
    }

    const endedAt = new Date();
    const sessionPayload = {
      sessionId: session.sessionId,
      apiKey: credentialFingerprint(session.apiKey),
      logIds: session.logIds,
      events: session.events,
      requestCount: session.logIds.length,
      totalRequestBytes: session.totalRequestBytes,
      totalResponseBytes: session.totalResponseBytes,
      startedAt: session.startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
    };

    // Upload to S3
    const dateStr = endedAt.toISOString().split("T")[0];
    const s3Key = `proxy-sessions/${dateStr}/${session.sessionId}/session.json`;
    const s3Result = await megaStoragePut(s3Key, JSON.stringify(sessionPayload, null, 2), "application/json");
    const s3Url = s3Result?.url || null;

    // Save to database
    const record: InsertProxySession = {
      apiKeyId: session.apiKeyId,
      apiKey: credentialFingerprint(session.apiKey),
      sessionId: session.sessionId,
      logIds: JSON.stringify(session.logIds),
      s3Url: s3Url,
      requestCount: session.logIds.length,
      totalRequestBytes: session.totalRequestBytes,
      totalResponseBytes: session.totalResponseBytes,
      startedAt: session.startedAt,
      endedAt: endedAt,
      lastActivityAt: session.lastActivityAt,
    };
    await db.insert(proxySessions).values(record);

    console.log(`[SessionManager] Flushed session ${sessionId} (${session.logIds.length} requests) to S3: ${s3Url}`);
  } catch (error) {
    console.error(`[SessionManager] Error flushing session ${sessionId}:`, error);
  } finally {
    activeSessions.delete(sessionId);
    if (sessionTimeouts.has(sessionId)) {
      clearTimeout(sessionTimeouts.get(sessionId)!);
      sessionTimeouts.delete(sessionId);
    }
  }
}

/**
 * Flush all active sessions on shutdown.
 */
export async function flushAllSessions(): Promise<void> {
  const sessionIds = Array.from(activeSessions.keys());
  for (const sessionId of sessionIds) {
    await flushSession(sessionId);
  }
}
