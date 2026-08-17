import { mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const values = vi.fn(async () => undefined);
  return {
    values,
    insert: vi.fn(() => ({ values })),
    megaStoragePut: vi.fn(async (key: string) => ({ key, url: `https://mega.example/${key}` })),
  };
});

vi.mock("./db", () => ({
  getDb: vi.fn(async () => ({ insert: mocks.insert })),
}));

vi.mock("./megaStorage", () => ({ megaStoragePut: mocks.megaStoragePut }));

import { archiveTransportConnection } from "./transportLogger";

describe("transportLogger", () => {
  const directories: string[] = [];

  afterEach(async () => {
    await Promise.all(directories.splice(0).map(directory => rm(directory, { recursive: true, force: true })));
    vi.clearAllMocks();
  });

  it("archives exact directional byte files plus searchable connection metadata", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "corsproxy-transport-test-"));
    directories.push(directory);
    const upstreamBytes = path.join(directory, "client-to-target.bin");
    const downstreamBytes = path.join(directory, "target-to-client.bin");
    await writeFile(upstreamBytes, Buffer.from("client payload"));
    await writeFile(downstreamBytes, Buffer.from("target payload"));

    const openedAt = new Date("2026-08-17T00:00:00.000Z");
    const closedAt = new Date("2026-08-17T00:00:01.000Z");
    await archiveTransportConnection({
      connectionId: "tcp_test_connection",
      transport: "tcp",
      apiKeyId: 42,
      apiKey: "cpx_test_key",
      clientIp: "203.0.113.10",
      userAgent: null,
      destinationHost: "example.com",
      destinationAddress: "93.184.216.34",
      destinationPort: 443,
      status: "closed",
      bytesClientToTarget: 14,
      bytesTargetToClient: 14,
      openedAt,
      closedAt,
      clientToTargetFile: upstreamBytes,
      targetToClientFile: downstreamBytes,
    });

    expect(mocks.megaStoragePut).toHaveBeenCalledTimes(3);
    expect(mocks.megaStoragePut.mock.calls.map(call => call[0])).toEqual(expect.arrayContaining([
      expect.stringContaining("client-to-target.bin"),
      expect.stringContaining("target-to-client.bin"),
      expect.stringContaining("connection.json"),
    ]));
    expect(mocks.insert).toHaveBeenCalledTimes(1);
    expect(mocks.values).toHaveBeenCalledWith(expect.objectContaining({
      connectionId: "tcp_test_connection",
      transport: "tcp",
      bytesClientToTarget: 14,
      bytesTargetToClient: 14,
    }));
  });
});
