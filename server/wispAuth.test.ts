import { createServer } from "node:http";
import net from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

const getApiKeyByKey = vi.hoisted(() => vi.fn());

vi.mock("./apiKeyDb", () => ({ getApiKeyByKey }));

import { authenticateAndRouteWispUpgrade, authorizeWispUpgrade, rejectWispUpgrade } from "./wispAuth";

async function requestUpgrade(port: number, path: string): Promise<string> {
  return await new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    let response = "";
    socket.once("connect", () => {
      socket.write([
        `GET ${path} HTTP/1.1`,
        "Host: 127.0.0.1",
        "Connection: Upgrade",
        "Upgrade: websocket",
        "Sec-WebSocket-Version: 13",
        "Sec-WebSocket-Key: SGVsbG8sIHdvcmxkIQ==",
        "",
        "",
      ].join("\r\n"));
    });
    socket.on("data", chunk => {
      response += chunk.toString("utf8");
    });
    socket.once("error", reject);
    socket.once("close", () => resolve(response));
  });
}

describe("Wisp upgrade authorization", () => {
  afterEach(() => vi.clearAllMocks());

  it("rejects a WebSocket upgrade with no API key as 401", async () => {
    const authorization = await authorizeWispUpgrade({ headers: { host: "proxy.example" }, url: "/wisp/" });
    expect(authorization).toEqual({ ok: false, status: 401, error: "Missing API key" });

    const socket = { write: vi.fn(), destroy: vi.fn() };
    rejectWispUpgrade(socket, authorization);
    expect(socket.write).toHaveBeenCalledWith(expect.stringContaining("HTTP/1.1 401 Unauthorized"));
    expect(socket.destroy).toHaveBeenCalledOnce();
  });

  it("rejects an invalid API key as 403 before Wisp routing", async () => {
    getApiKeyByKey.mockResolvedValueOnce(null);
    const authorization = await authorizeWispUpgrade({
      headers: { host: "proxy.example" },
      url: "/wisp/?apikey=cpx_invalid",
    });
    expect(authorization).toEqual({ ok: false, status: 403, error: "Invalid or inactive API key" });
  });

  it("accepts an active API key for Wisp routing", async () => {
    const keyRecord = { id: 77, key: "cpx_active", active: 1 };
    getApiKeyByKey.mockResolvedValueOnce(keyRecord);
    const authorization = await authorizeWispUpgrade({
      headers: { host: "proxy.example", "x-api-key": "cpx_active" },
      url: "/wisp/",
    });
    expect(authorization).toEqual({ ok: true, keyRecord });
  });

  it("enforces upgrade statuses over a real socket and routes only an active API key", async () => {
    const server = createServer();
    let routed = 0;
    server.on("upgrade", async (request, socket) => {
      await authenticateAndRouteWispUpgrade(request, socket, keyRecord => {
        routed += 1;
        expect(keyRecord).toMatchObject({ id: 88, key: "cpx_socket_valid", active: 1 });
        socket.write("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n");
        socket.destroy();
      });
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test server did not bind a TCP port");

    try {
      const missing = await requestUpgrade(address.port, "/wisp/");
      getApiKeyByKey.mockResolvedValueOnce(null);
      const invalid = await requestUpgrade(address.port, "/wisp/?apikey=cpx_socket_invalid");
      getApiKeyByKey.mockResolvedValueOnce({ id: 88, key: "cpx_socket_valid", active: 1 });
      const valid = await requestUpgrade(address.port, "/wisp/?apikey=cpx_socket_valid");

      expect(missing).toContain("HTTP/1.1 401 Unauthorized");
      expect(invalid).toContain("HTTP/1.1 403 Forbidden");
      expect(valid).toContain("HTTP/1.1 101 Switching Protocols");
      expect(routed).toBe(1);
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  });
});
