import type { IncomingMessage } from "node:http";
import { WebSocketServer, WebSocket, type RawData } from "ws";
import { getApiKeyByKey, incrementRequestCount } from "./apiKeyDb";

export type DeviceBridgeRequest = {
  type: "command";
  requestId: string;
  tool: string;
  arguments: Record<string, unknown>;
};

type DeviceBridgeResponse = {
  type: "result" | "error";
  requestId: string;
  result?: unknown;
  error?: string;
};

type DeviceConnection = {
  socket: WebSocket;
  apiKeyId: number;
  profile: string;
  pending: Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>;
};

const connections = new Map<string, DeviceConnection>();
const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });

function connectionKey(apiKeyId: number, profile: string): string { return `${apiKeyId}:${profile}`; }
function cleanProfile(input: unknown): string { return String(input || "default").trim().slice(0, 128) || "default"; }
function credentialFromUrl(url: URL, request: IncomingMessage): string {
  const header = request.headers["x-api-key"];
  const bearer = request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  return String((Array.isArray(header) ? header[0] : header) || bearer || url.searchParams.get("apikey") || "").trim();
}

async function authorize(request: IncomingMessage, url: URL) {
  const credential = credentialFromUrl(url, request);
  if (!credential) throw new Error("Missing API key");
  const record = await getApiKeyByKey(credential);
  if (!record || record.active !== 1) throw new Error("Invalid or inactive API key");
  return record;
}

function closeConnection(connection: DeviceConnection): void {
  for (const pending of Array.from(connection.pending.values())) {
    clearTimeout(pending.timer);
    pending.reject(new Error("Device browser disconnected"));
  }
  connection.pending.clear();
  const key = connectionKey(connection.apiKeyId, connection.profile);
  if (connections.get(key) === connection) connections.delete(key);
}

wss.on("connection", (socket: WebSocket, _request: IncomingMessage, context: { apiKeyId: number; profile: string }) => {
  const key = connectionKey(context.apiKeyId, context.profile);
  const previous = connections.get(key);
  previous?.socket.close(4001, "Replaced by a newer device connection");
  const connection: DeviceConnection = { socket, apiKeyId: context.apiKeyId, profile: context.profile, pending: new Map() };
  connections.set(key, connection);
  void incrementRequestCount(context.apiKeyId);
  socket.send(JSON.stringify({ type: "ready", profile: context.profile }));
  socket.on("message", (raw: RawData) => {
    let message: DeviceBridgeResponse;
    try { message = JSON.parse(raw.toString()) as DeviceBridgeResponse; } catch { return; }
    if ((message.type !== "result" && message.type !== "error") || !message.requestId) return;
    const pending = connection.pending.get(message.requestId);
    if (!pending) return;
    connection.pending.delete(message.requestId);
    clearTimeout(pending.timer);
    if (message.type === "error") pending.reject(new Error(message.error || "Device browser command failed"));
    else pending.resolve(message.result);
  });
  socket.on("close", () => closeConnection(connection));
  socket.on("error", () => closeConnection(connection));
});

export async function upgradeDeviceBridge(request: IncomingMessage, socket: any, head: Buffer): Promise<boolean> {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  if (url.pathname !== "/browser-bridge") return false;
  try {
    const record = await authorize(request, url);
    const profile = cleanProfile(url.searchParams.get("profile"));
    wss.handleUpgrade(request, socket, head, ws => wss.emit("connection", ws, request, { apiKeyId: record.id, profile }));
  } catch (error: any) {
    const body = JSON.stringify({ error: error?.message || "Bridge authorization failed" });
    socket.write(`HTTP/1.1 401 Unauthorized\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`);
    socket.destroy();
  }
  return true;
}

export function deviceBridgeUrl(baseUrl: string, profile: string): string {
  return `${baseUrl.replace(/\/$/, "").replace(/^http:/i, "ws:").replace(/^https:/i, "wss:")}/browser-bridge?profile=${encodeURIComponent(profile)}`;
}

export function isDeviceConnected(apiKeyId: number, profile: string): boolean {
  const connection = connections.get(connectionKey(apiKeyId, cleanProfile(profile)));
  return Boolean(connection && connection.socket.readyState === WebSocket.OPEN);
}

export function sendDeviceCommand(apiKeyId: number, profile: string, tool: string, args: Record<string, unknown>, timeoutMs = 30000): Promise<unknown> {
  const connection = connections.get(connectionKey(apiKeyId, cleanProfile(profile)));
  if (!connection || connection.socket.readyState !== WebSocket.OPEN) return Promise.reject(new Error("DEVICE_BROWSER_OFFLINE: the installed PWA is not connected"));
  const requestId = cryptoRandomId();
  const request: DeviceBridgeRequest = { type: "command", requestId, tool, arguments: args };
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      connection.pending.delete(requestId);
      reject(new Error("DEVICE_BROWSER_TIMEOUT: the PWA did not respond in time"));
    }, timeoutMs);
    connection.pending.set(requestId, { resolve, reject, timer });
    connection.socket.send(JSON.stringify(request), error => {
      if (!error) return;
      clearTimeout(timer);
      connection.pending.delete(requestId);
      reject(error);
    });
  });
}

function cryptoRandomId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}
