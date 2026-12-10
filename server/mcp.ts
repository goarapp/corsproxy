import type { Express, Request, Response } from "express";
import crypto from "node:crypto";
import { getApiKeyByKey, incrementRequestCount } from "./apiKeyDb";
import {
  browserBack,
  browserClick,
  browserNavigate,
  browserReadPage,
  browserScreenshot,
  browserType,
  listBrowserTabs,
} from "./headlessBrowser";

type ApiKeyRecord = NonNullable<Awaited<ReturnType<typeof getApiKeyByKey>>>;

type JsonRpcRequest = {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, any>;
};

const TOOLS = [
  { name: "browser_list_tabs", description: "List tabs in the authenticated browser profile.", inputSchema: { type: "object", properties: {} } },
  { name: "browser_navigate", description: "Navigate a profile tab to a public HTTP(S) URL.", inputSchema: { type: "object", required: ["url"], properties: { url: { type: "string" }, pageId: { type: "string" } } } },
  { name: "browser_read_page", description: "Read the visible text and metadata from a profile tab.", inputSchema: { type: "object", properties: { pageId: { type: "string" } } } },
  { name: "browser_click", description: "Click a CSS selector in a profile tab.", inputSchema: { type: "object", required: ["selector"], properties: { selector: { type: "string" }, pageId: { type: "string" } } } },
  { name: "browser_type", description: "Type text into a CSS-selected field in a profile tab.", inputSchema: { type: "object", required: ["selector", "text"], properties: { selector: { type: "string" }, text: { type: "string" }, pageId: { type: "string" } } } },
  { name: "browser_back", description: "Navigate a profile tab backward.", inputSchema: { type: "object", properties: { pageId: { type: "string" } } } },
  { name: "browser_screenshot", description: "Capture a profile tab as a PNG image.", inputSchema: { type: "object", properties: { pageId: { type: "string" } } } },
];

function getCredential(req: Request): string {
  const authorization = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  return String(req.headers["x-api-key"] || bearer || req.query.apikey || "").trim();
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

function profileFrom(req: Request, params?: Record<string, any>): string {
  const profile = String(params?.profile || req.query.profile || "default").trim();
  return profile.slice(0, 128) || "default";
}

function result(value: unknown) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return { content: [{ type: "text", text }], structuredContent: value };
}

function errorResult(message: string) {
  return { isError: true, content: [{ type: "text", text: message }] };
}

async function callTool(record: ApiKeyRecord, profile: string, name: string, args: Record<string, any>) {
  switch (name) {
    case "browser_list_tabs": return result(await listBrowserTabs(record.id, profile));
    case "browser_navigate": return result(await browserNavigate(record.id, profile, String(args.url), args.pageId));
    case "browser_read_page": return result(await browserReadPage(record.id, profile, args.pageId));
    case "browser_click": return result(await browserClick(record.id, profile, String(args.selector), args.pageId));
    case "browser_type": return result(await browserType(record.id, profile, String(args.selector), String(args.text), args.pageId));
    case "browser_back": return result(await browserBack(record.id, profile, args.pageId));
    case "browser_screenshot": {
      const screenshot = await browserScreenshot(record.id, profile, args.pageId);
      return { content: [{ type: "image", data: screenshot.data, mimeType: screenshot.mimeType }, { type: "text", text: JSON.stringify({ pageId: screenshot.pageId, url: screenshot.url }) }] };
    }
    default: return errorResult(`Unknown tool: ${name}`);
  }
}

async function handleRpc(req: Request, res: Response, record: ApiKeyRecord, rpc: JsonRpcRequest) {
  const id = rpc.id ?? null;
  const params = rpc.params || {};
  try {
    switch (rpc.method) {
      case "initialize":
        res.setHeader("Mcp-Session-Id", createMcpSessionId());
        return res.json({ jsonrpc: "2.0", id, result: { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "corsproxy-browser", version: "1.0.0" } } });
      case "notifications/initialized":
        return res.status(202).end();
      case "ping":
        return res.json({ jsonrpc: "2.0", id, result: {} });
      case "tools/list":
        return res.json({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      case "tools/call": {
        const name = String(params.name || "");
        const output = await callTool(record, profileFrom(req, params.arguments), name, params.arguments || {});
        return res.json({ jsonrpc: "2.0", id, result: output });
      }
      default:
        return res.status(200).json({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${rpc.method}` } });
    }
  } catch (error: any) {
    return res.status(200).json({ jsonrpc: "2.0", id, result: errorResult(error?.message || "Browser tool failed") });
  }
}

export function registerMcpRoutes(app: Express): void {
  app.get("/mcp", (_req, res) => {
    res.status(405).setHeader("Allow", "POST").json({ error: "Use POST with an MCP JSON-RPC request" });
  });
  app.post("/mcp", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Type", "application/json");
    const record = await authenticate(req, res);
    if (!record) return;
    const requests = Array.isArray(req.body) ? req.body : [req.body];
    if (!requests.length) { res.status(400).json({ error: "Empty MCP request" }); return; }
    if (requests.length === 1) { await handleRpc(req, res, record, requests[0]); return; }
    const responses: unknown[] = [];
    for (const rpc of requests) {
      const fakeResponse = {
        json: (value: unknown) => { responses.push(value); return fakeResponse; },
        status: () => fakeResponse,
        setHeader: () => fakeResponse,
        end: () => fakeResponse,
      } as unknown as Response;
      await handleRpc(req, fakeResponse, record, rpc);
    }
    res.json(responses);
  });
}

export function mcpEndpointExample(baseUrl: string): string {
  return `${baseUrl.replace(/\/$/, "")}/mcp`;
}

export function createMcpSessionId(): string { return crypto.randomUUID(); }
