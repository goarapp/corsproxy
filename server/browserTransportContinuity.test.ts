import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const transportPath = new URL("../proxy-browser/js/proxy/worker-transport.js", import.meta.url);

describe("browser proxy continuity contract", () => {
  it("marks browser requests with an active proxy as profile-scoped", async () => {
    const source = await readFile(transportPath, "utf8");
    expect(source).toContain("_profileScoped:Boolean(m.proxy && !String(m.proxy).startsWith('loc:'))");
    expect(source).toContain("_profileScoped && !hasValidProxy");
    expect(source).toContain("PROFILE_PROXY_UNAVAILABLE");
  });

  it("rejects a failed selected proxy before direct or relay fallback code", async () => {
    const source = await readFile(transportPath, "utf8");
    const failedProxyGuard = source.indexOf("PROFILE_PROXY_FAILED: selected profile proxy failed");
    const directFallback = source.indexOf("const directOpts=Object.assign({},baseOpts,{redirect:'manual'})");
    const relayFallback = source.indexOf("const relays=");

    expect(failedProxyGuard).toBeGreaterThan(0);
    expect(directFallback).toBeGreaterThan(failedProxyGuard);
    expect(relayFallback).toBeGreaterThan(failedProxyGuard);
    expect(source).toContain("no direct or relay fallback was used");
  });
});
