import { describe, expect, it } from "vitest";
import { isPublicRoutableAddress, resolvePublicHttpDestination, resolveTcpDestination } from "./transportPolicy";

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

  it("allows the full externally reachable port range for public destinations", async () => {
    const destination = await resolveTcpDestination("example.com", 65535);
    expect(destination.port).toBe(65535);
    expect(isPublicRoutableAddress(destination.address)).toBe(true);
  });

  it("classifies reserved and internal ranges as non-public", () => {
    expect(isPublicRoutableAddress("8.8.8.8")).toBe(true);
    for (const address of [
      "127.0.0.1",
      "10.0.0.1",
      "100.64.0.1",
      "169.254.1.1",
      "192.0.2.1",
      "198.18.0.1",
      "192.168.1.1",
      "::1",
      "fc00::1",
      "fe80::1",
      "2001:db8::1",
      "ff02::1",
    ]) {
      expect(isPublicRoutableAddress(address), address).toBe(false);
    }
  });

  it("validates HTTP(S) URLs while rejecting non-HTTP protocols", async () => {
    const destination = await resolvePublicHttpDestination(new URL("https://example.com:8443/health"));
    expect(destination.port).toBe(8443);
    await expect(resolvePublicHttpDestination(new URL("ftp://example.com/file"))).rejects.toThrow("http or https");
  });
});
