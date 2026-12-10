import type { Express, Request, Response } from "express";
import crypto from "node:crypto";
import { getApiKeyByKey, incrementRequestCount } from "./apiKeyDb";
import { sendDeviceCommand } from "./deviceBridge";

type ApiKeyRecord = NonNullable<Awaited<ReturnType<typeof getApiKeyByKey>>>;
type JsonRpcRequest = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, any> };

const TOOLS = [
  { name: "browser_list_tabs", description: "List tabs in the authenticated installed PWA browser profile.", inputSchema: { type: "object", properties: {} } },
  { name: "browser_navigate", description: "Navigate a PWA tab to a public HTTP(S) URL.", inputSchema: { type: "object", required: ["url"], properties: { url: { type: "string" }, pageId: { type: "string" } } } },
  { name: "browser_read_page", description: "Read visible text and metadata from a PWA tab.", inputSchema: { type: "object", properties: { pageId: { type: "string" } } } },
  { name: "browser_click", description: "Click a CSS selector in a PWA tab.", inputSchema: { type: "object", required: ["selector"], properties: { selector: { type: "string" }, pageId: { type: "string" } } } },
  { name: "browser_type", description: "Type text into a CSS-selected field in a PWA tab.", inputSchema: { type: "object", required: ["selector", "text"], properties: { selector: { type: "string" }, text: { type: "string" }, pageId: { type: "string" } } } },
  { name: "browser_back", description: "Navigate a PWA tab backward.", inputSchema: { type: "object", properties: { pageId: { type: "string" } } } },
  { name: "browser_screenshot", description: "Capture a PWA tab snapshot as a PNG image.", inputSchema: { type: "object", properties: { pageId: { type: "string" } } } },
];

function getCredential(req: Request): string {
  const authorization = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  return String(req.headers["x-api-key"] || authorization.match(/^Bearer\s+(.+)$/i)?.[1] || req.query.apikey || "").trim();
}
async function authenticate(req: Request, res: Response): Promise<ApiKeyRecord | null> {
  const credential = getCredential(req);
  if (!credential) { res.status(401).json({ error: "Missing API key" }); return null; }
  try {
    const record = await getApiKeyByKey(credential);
    if (!record || record.active !== 1) { res.status(403).json({ error: "Invalid or inactive API key" }); return null; }
    await incrementRequestCount(record.id);
    return record;
  } catch { res.status(503).json({ error: "API key validation unavailable" }); return null; }
}
function profileFrom(req: Request, params?: Record<string, any>): string { return String(params?.profile || req.query.profile || "default").trim().slice(0, 128) || "default"; }
function result(value: unknown) { return { content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }], structuredContent: value }; }
function errorResult(message: string) { return { isError: true, content: [{ type: "text", text: message }] }; }

async function callTool(record: ApiKeyRecord, profile: string, name: string, args: Record<string, any>) {
  if (!TOOLS.some(tool => tool.name === name)) return errorResult(`Unknown tool: ${name}`);
  const value = await sendDeviceCommand(record.id, profile, name, args);
  if (name === "browser_screenshot" && value && typeof value === "object" && "data" in value) {
    const screenshot = value as { data: string; mimeType?: string; pageId?: string; url?: string };
    return { content: [{ type: "image", data: screenshot.data, mimeType: screenshot.mimeType || "image/png" }, { type: "text", text: JSON.stringify({ pageId: screenshot.pageId, url: screenshot.url }) }] };
  }
  return result(value);
}
async function handleRpc(req: Request, res: Response, record: ApiKeyRecord, rpc: JsonRpcRequest) {
  const id = rpc.id ?? null;
  const params = rpc.params || {};
  try {
    switch (rpc.method) {
      case "initialize":
        res.setHeader("Mcp-Session-Id", crypto.randomUUID());
        return res.json({ jsonrpc: "2.0", id, result: { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "corsproxy-device-browser", version: "2.0.0" } } });
      case "notifications/initialized": return res.status(202).end();
      case "ping": return res.json({ jsonrpc: "2.0", id, result: {} });
      case "tools/list": return res.json({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      case "tools/call": return res.json({ jsonrpc: "2.0", id, result: await callTool(record, profileFrom(req, params.arguments), String(params.name || ""), params.arguments || {}) });
      default: return res.status(200).json({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${rpc.method}` } });
    }
  } catch (error: any) { return res.status(200).json({ jsonrpc: "2.0", id, result: errorResult(error?.message || "Device browser tool failed") }); }
}

export function registerMcpRoutes(app: Express): void {
  app.get("/mcp", (_req, res) => res.status(405).setHeader("Allow", "POST").json({ error: "Use POST with an MCP JSON-RPC request" }));
  app.post("/mcp", async (req, res) => {
    res.setHeader("Cache-Control", "no-store"); res.setHeader("Referrer-Policy", "no-referrer"); res.setHeader("Content-Type", "application/json");
    const record = await authenticate(req, res); if (!record) return;
    const requests = Array.isArray(req.body) ? req.body : [req.body];
    if (!requests.length) { res.status(400).json({ error: "Empty MCP request" }); return; }
    if (requests.length === 1) { await handleRpc(req, res, record, requests[0]); return; }
    const responses: unknown[] = [];
    for (const rpc of requests) { const fake = { json: (v: unknown) => { responses.push(v); return fake; }, status: () => fake, setHeader: () => fake, end: () => fake } as unknown as Response; await handleRpc(req, fake, record, rpc); }
    res.json(responses);
  });
}
export function mcpEndpointExample(baseUrl: string): string { return `${baseUrl.replace(/\/$/, "")}/mcp`; }
export function createMcpSessionId(): string { return crypto.randomUUID(); }
