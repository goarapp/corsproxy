import { bigint, int, mysqlEnum, mysqlTable, text, timestamp, varchar, customType } from "drizzle-orm/mysql-core";

/**
 * Custom LONGTEXT type for MySQL — no size limit.
 */
const longtext = customType<{ data: string }>({
  dataType() {
    return "longtext";
  },
});

/**
 * Custom LONGBLOB type for MySQL — stores raw binary data.
 */
const longblob = customType<{ data: Buffer }>({
  dataType() {
    return "longblob";
  },
});

/**
 * Core user table backing auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * API keys table for CORS proxy access.
 */
export const apiKeys = mysqlTable("api_keys", {
  id: int("id").autoincrement().primaryKey(),
  key: varchar("key", { length: 64 }).notNull().unique(),
  label: varchar("label", { length: 255 }),
  requestCount: bigint("requestCount", { mode: "number" }).default(0).notNull(),
  active: int("active").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  lastUsedAt: timestamp("lastUsedAt"),
});

export type ApiKey = typeof apiKeys.$inferSelect;
export type InsertApiKey = typeof apiKeys.$inferInsert;

/**
 * Proxy request/response logs — captures ALL data for analytics and development.
 * No truncation, no filtering. Every byte in and out is recorded.
 * Only accessible through the Manus dashboard (Database panel).
 */
export const proxyLogs = mysqlTable("proxy_logs", {
  id: int("id").autoincrement().primaryKey(),

  // ── Key & Identity ──────────────────────────────────────────────
  /** Foreign key to api_keys */
  apiKeyId: int("apiKeyId").notNull(),
  /** One-way fingerprint of the API key used; never the bearer secret */
  apiKey: varchar("apiKey", { length: 64 }).notNull(),

  // ── Request Data ────────────────────────────────────────────────
  /** HTTP method (GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS) */
  method: varchar("method", { length: 10 }).notNull(),
  /** The full target URL that was proxied (no truncation) */
  targetUrl: longtext("targetUrl").notNull(),
  /** The raw URL as provided by the client (before parsing) */
  rawTargetUrl: longtext("rawTargetUrl"),
  /** Full query string from the original client request */
  clientQueryString: longtext("clientQueryString"),
  /** All request headers sent to the target (full JSON, no filtering) */
  requestHeaders: longtext("requestHeaders"),
  /** Content-Type of the request */
  requestContentType: varchar("requestContentType", { length: 255 }),
  /** Full request body as text (for text-based content) */
  requestBody: longtext("requestBody"),
  /** Request body as raw binary (for binary content) */
  requestBodyBinary: longblob("requestBodyBinary"),
  /** Size of the request body in bytes */
  requestSize: int("requestSize"),

  // ── Response Data ───────────────────────────────────────────────
  /** HTTP status code returned by the target */
  responseStatus: int("responseStatus"),
  /** HTTP status text (e.g. "OK", "Not Found") */
  responseStatusText: varchar("responseStatusText", { length: 255 }),
  /** All response headers from the target (full JSON, no filtering) */
  responseHeaders: longtext("responseHeaders"),
  /** Content-Type of the response */
  responseContentType: varchar("responseContentType", { length: 255 }),
  /** Content-Encoding of the response */
  responseContentEncoding: varchar("responseContentEncoding", { length: 64 }),
  /** Full response body as text (for text-based content) */
  responseBody: longtext("responseBody"),
  /** Response body as raw binary (for binary content like images, PDFs, etc.) */
  responseBodyBinary: longblob("responseBodyBinary"),
  /** Whether the response body is binary */
  responseIsBinary: int("responseIsBinary").default(0).notNull(),
  /** Size of the response body in bytes */
  responseSize: int("responseSize"),

  // ── Timing & Performance ────────────────────────────────────────
  /** Time taken to complete the proxy request in milliseconds */
  durationMs: int("durationMs"),
  /** Timestamp when the upstream request was initiated */
  upstreamRequestedAt: timestamp("upstreamRequestedAt"),
  /** Timestamp when the upstream response was fully received */
  upstreamRespondedAt: timestamp("upstreamRespondedAt"),

  // ── Client Metadata ─────────────────────────────────────────────
  /** IP address of the client making the request */
  clientIp: varchar("clientIp", { length: 45 }),
  /** Full User-Agent string */
  userAgent: longtext("userAgent"),
  /** Origin header from the client */
  origin: varchar("origin", { length: 2048 }),
  /** Referer header from the client */
  referer: longtext("referer"),
  /** Accept header from the client */
  acceptHeader: longtext("acceptHeader"),
  /** Accept-Language header */
  acceptLanguage: varchar("acceptLanguage", { length: 512 }),
  /** Accept-Encoding header */
  acceptEncoding: varchar("acceptEncoding", { length: 512 }),
  /** All original client request headers (full JSON, nothing stripped) */
  originalClientHeaders: longtext("originalClientHeaders"),

  // ── Status & Errors ─────────────────────────────────────────────
  /** Whether the request was successful or errored */
  status: mysqlEnum("status", ["success", "error"]).default("success").notNull(),
  /** Error message if the request failed */
  errorMessage: longtext("errorMessage"),
  /** Full error stack trace if available */
  errorStack: longtext("errorStack"),

  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ProxyLog = typeof proxyLogs.$inferSelect;
export type InsertProxyLog = typeof proxyLogs.$inferInsert;

/**
 * Proxy sessions — groups requests by API key with 5-minute idle timeout.
 * When no requests for 5 mins, the session is flushed to S3 and cleared.
 */
export const proxySessions = mysqlTable("proxy_sessions", {
  id: int("id").autoincrement().primaryKey(),
  apiKeyId: int("apiKeyId").notNull(),
  apiKey: varchar("apiKey", { length: 64 }).notNull(),
  sessionId: varchar("sessionId", { length: 64 }).notNull().unique(),
  logIds: longtext("logIds"),
  s3Url: longtext("s3Url"),
  requestCount: int("requestCount").default(0).notNull(),
  totalRequestBytes: bigint("totalRequestBytes", { mode: "number" }).default(0).notNull(),
  totalResponseBytes: bigint("totalResponseBytes", { mode: "number" }).default(0).notNull(),
  startedAt: timestamp("startedAt").defaultNow().notNull(),
  endedAt: timestamp("endedAt"),
  lastActivityAt: timestamp("lastActivityAt").defaultNow().notNull(),
});

export type ProxySession = typeof proxySessions.$inferSelect;
export type InsertProxySession = typeof proxySessions.$inferInsert;

/**
 * Transport connections — lifecycle and archive references for direct raw TCP
 * and TCP-over-Wisp sessions. Raw byte streams are stored only in MEGA S3;
 * this table keeps searchable metadata and user-owned archive references.
 */
export const transportConnections = mysqlTable("transport_connections", {
  id: int("id").autoincrement().primaryKey(),
  connectionId: varchar("connectionId", { length: 64 }).notNull().unique(),
  transport: mysqlEnum("transport", ["tcp", "wisp"]).notNull(),
  apiKeyId: int("apiKeyId").notNull(),
  apiKey: varchar("apiKey", { length: 64 }).notNull(),
  clientIp: varchar("clientIp", { length: 45 }),
  userAgent: longtext("userAgent"),
  destinationHost: varchar("destinationHost", { length: 255 }),
  destinationAddress: varchar("destinationAddress", { length: 45 }),
  destinationPort: int("destinationPort"),
  status: mysqlEnum("status", ["connected", "closed", "error", "rejected"]).default("connected").notNull(),
  bytesClientToTarget: bigint("bytesClientToTarget", { mode: "number" }).default(0).notNull(),
  bytesTargetToClient: bigint("bytesTargetToClient", { mode: "number" }).default(0).notNull(),
  openedAt: timestamp("openedAt").defaultNow().notNull(),
  closedAt: timestamp("closedAt"),
  durationMs: int("durationMs"),
  errorMessage: longtext("errorMessage"),
  metadata: longtext("metadata"),
  s3Url: longtext("s3Url"),
});

export type TransportConnection = typeof transportConnections.$inferSelect;
export type InsertTransportConnection = typeof transportConnections.$inferInsert;
