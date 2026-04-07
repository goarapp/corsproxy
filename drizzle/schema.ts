import { bigint, int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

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
 * No login required — keys are generated openly.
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
 * Proxy request/response logs for analytics and development.
 * Records all data passed in and out of the proxy.
 * Only accessible through the Manus dashboard (Database panel).
 */
export const proxyLogs = mysqlTable("proxy_logs", {
  id: int("id").autoincrement().primaryKey(),
  /** Foreign key to api_keys */
  apiKeyId: int("apiKeyId").notNull(),
  /** The API key string used (for quick reference) */
  apiKey: varchar("apiKey", { length: 64 }).notNull(),
  /** HTTP method used (GET, POST, etc.) */
  method: varchar("method", { length: 10 }).notNull(),
  /** The target URL that was proxied */
  targetUrl: text("targetUrl").notNull(),
  /** Request headers sent to the target (JSON) */
  requestHeaders: text("requestHeaders"),
  /** Request body sent to the target */
  requestBody: text("requestBody"),
  /** HTTP status code returned by the target */
  responseStatus: int("responseStatus"),
  /** Response headers from the target (JSON) */
  responseHeaders: text("responseHeaders"),
  /** Response body from the target (truncated to 64KB for storage) */
  responseBody: text("responseBody"),
  /** Response size in bytes */
  responseSize: int("responseSize"),
  /** Time taken to complete the proxy request in milliseconds */
  durationMs: int("durationMs"),
  /** IP address of the client making the request */
  clientIp: varchar("clientIp", { length: 45 }),
  /** User-Agent of the client */
  userAgent: text("userAgent"),
  /** Whether the request was successful or errored */
  status: mysqlEnum("status", ["success", "error"]).default("success").notNull(),
  /** Error message if the request failed */
  errorMessage: text("errorMessage"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ProxyLog = typeof proxyLogs.$inferSelect;
export type InsertProxyLog = typeof proxyLogs.$inferInsert;
