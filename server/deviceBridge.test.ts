import { createServer, type Server } from "node:http";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import WebSocket from "ws";

const { getApiKeyByKey, incrementRequestCount } = vi.hoisted(() => ({
  getApiKeyByKey: vi.fn(async (key: string) => key === "valid-key" ? ({ id: 77, key, active: 1 }) : null),
  incrementRequestCount: vi.fn(async () => undefined),
}));
vi.mock("./apiKeyDb", () => ({ getApiKeyByKey, incrementRequestCount }));

import { upgradeDeviceBridge, sendDeviceCommand } from "./deviceBridge";

let server: Server;
let address: string;

function openDevice(profile = "default"): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`${address}/browser-bridge?apikey=valid-key&profile=${encodeURIComponent(profile)}`);
    socket.once("open", () => resolve(socket));
    socket.once("error", reject);
  });
}

beforeAll(async () => {
  server = createServer();
  server.on("upgrade", (request, socket, head) => void upgradeDeviceBridge(request, socket, head));
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const info = server.address();
  if (!info || typeof info === "string") throw new Error("Test server did not bind");
  address = `ws://127.0.0.1:${info.port}`;
});

afterEach(() => vi.clearAllMocks());
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); });

describe("device bridge", () => {
  it("rejects an unauthenticated upgrade", async () => {
    const status = await new Promise<number>(resolve => {
      const socket = new WebSocket(`${address}/browser-bridge`);
      socket.on("unexpected-response", (_request, response) => { resolve(response.statusCode || 0); socket.close(); });
      socket.on("error", () => undefined);
    });
    expect(status).toBe(401);
  });

  it("forwards a command to the matching PWA profile", async () => {
    const socket = await openDevice("work");
    const command = sendDeviceCommand(77, "work", "browser_list_tabs", {}, 500);
    const message = await new Promise<any>(resolve => socket.once("message", raw => resolve(JSON.parse(raw.toString()))));
    expect(message.type).toBe("command");
    expect(message.tool).toBe("browser_list_tabs");
    socket.send(JSON.stringify({ type: "result", requestId: message.requestId, result: [{ pageId: "1" }] }));
    await expect(command).resolves.toEqual([{ pageId: "1" }]);
    socket.close();
  });

  it("reports offline and timeout states", async () => {
    await expect(sendDeviceCommand(77, "offline", "browser_list_tabs", {}, 20)).rejects.toThrow("DEVICE_BROWSER_OFFLINE");
    const socket = await openDevice("timeout");
    await expect(sendDeviceCommand(77, "timeout", "browser_read_page", {}, 20)).rejects.toThrow("DEVICE_BROWSER_TIMEOUT");
    socket.close();
  });
});
