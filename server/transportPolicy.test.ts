import { describe, expect, it } from "vitest";
import { resolveTcpDestination } from "./transportPolicy";

describe("transport destination policy", () => {
  it("rejects invalid destination ports", async () => {
    await expect(resolveTcpDestination("example.com", 0)).rejects.toThrow("Destination port");
    await expect(resolveTcpDestination("example.com", 65536)).rejects.toThrow("Destination port");
  });

  it("rejects loopback destinations by default", async () => {
    await expect(resolveTcpDestination("127.0.0.1", 443)).rejects.toThrow("private or reserved");
  });

  it("permits explicitly enabled private destinations for controlled development", async () => {
    const destination = await resolveTcpDestination("127.0.0.1", 443, { allowPrivateTargets: true });
    expect(destination.address).toBe("127.0.0.1");
    expect(destination.port).toBe(443);
  });

  it("successfully resolves public hostnames like example.com", async () => {
    const destination = await resolveTcpDestination("example.com", 80);
    expect(destination.host).toBe("example.com");
    expect(destination.port).toBe(80);
    expect(destination.address).toBeTruthy();
  });
});
