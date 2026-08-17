import net from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./apiKeyDb", () => ({
  getApiKeyByKey: vi.fn(async (key: string) => key === "cpx_test_key" ? { id: 42, key, active: 1 } : null),
  incrementRequestCount: vi.fn(async () => undefined),
}));

vi.mock("./transportLogger", () => ({
  archiveTransportConnection: vi.fn(async () => undefined),
}));

import { RawTcpRelay } from "./rawTcpRelay";

async function listen(server: net.Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  return (server.address() as net.AddressInfo).port;
}

describe("RawTcpRelay", () => {
  const servers: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(server => server.close()));
  });

  it("authenticates a versioned handshake then forwards exact bytes to the target", async () => {
    const echoServer = net.createServer(socket => socket.pipe(socket));
    const targetPort = await listen(echoServer);
    servers.push({ close: () => new Promise((resolve, reject) => echoServer.close(error => error ? reject(error) : resolve())) });

    const relay = new RawTcpRelay({ port: 0, host: "127.0.0.1", allowPrivateTargets: true });
    await relay.start();
    const relayPort = ((relay as any).server.address() as net.AddressInfo).port;
    servers.push({ close: () => relay.stop() });

    const client = net.createConnection({ host: "127.0.0.1", port: relayPort });
    const received: Buffer[] = [];
    client.on("data", data => received.push(data));

    await new Promise<void>((resolve, reject) => {
      client.once("connect", resolve);
      client.once("error", reject);
    });
    client.write(`${JSON.stringify({ version: 1, apiKey: "cpx_test_key", host: "127.0.0.1", port: targetPort })}\nhello-tcp`);

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Timed out waiting for echoed bytes")), 3000);
      const check = () => {
        const data = Buffer.concat(received).toString("utf8");
        if (data.includes('"ok":true') && data.includes("hello-tcp")) {
          clearTimeout(timeout);
          resolve();
        }
      };
      client.on("data", check);
      client.on("error", reject);
      check();
    });

    const data = Buffer.concat(received).toString("utf8");
    expect(data).toContain('"ok":true');
    expect(data).toContain("hello-tcp");
    client.destroy();
  });

  it("rejects missing or invalid API keys before opening a destination connection", async () => {
    const relay = new RawTcpRelay({ port: 0, host: "127.0.0.1", allowPrivateTargets: true });
    await relay.start();
    const relayPort = ((relay as any).server.address() as net.AddressInfo).port;
    servers.push({ close: () => relay.stop() });

    const client = net.createConnection({ host: "127.0.0.1", port: relayPort });
    const received: Buffer[] = [];
    client.on("data", data => received.push(data));
    await new Promise<void>((resolve, reject) => {
      client.once("connect", resolve);
      client.once("error", reject);
    });
    client.write(`${JSON.stringify({ version: 1, apiKey: "invalid", host: "127.0.0.1", port: 1 })}\n`);

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Timed out waiting for rejection")), 3000);
      client.on("close", () => {
        clearTimeout(timeout);
        resolve();
      });
      client.on("error", reject);
    });
    expect(Buffer.concat(received).toString("utf8")).toContain("Invalid or inactive API key");
  });
});
