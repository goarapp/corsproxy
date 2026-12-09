import { describe, expect, it } from "vitest";
import { getReverseProxyTarget } from "./reverseProxy";

function requestLike(params: Record<string, string> = {}, query: Record<string, string> = {}, headers: Record<string, string> = {}, body?: unknown) {
  return { params, query, headers, body } as any;
}

describe("reverse-proxy target extraction", () => {
  it("accepts the Proxy-Browser query contract", () => {
    expect(getReverseProxyTarget(requestLike({}, { url: "https://example.com/path" }))).toBe("https://example.com/path");
  });

  it("accepts the Proxy-Browser JSON body contract", () => {
    expect(getReverseProxyTarget(requestLike({}, {}, {}, { url: "https://example.com/body" }))).toBe("https://example.com/body");
  });

  it("accepts an encoded explicit reverse-proxy path", () => {
    expect(getReverseProxyTarget(requestLike({ 0: encodeURIComponent("https://example.com/path?q=1") }))).toBe("https://example.com/path?q=1");
  });

  it("accepts the x-target-url header", () => {
    expect(getReverseProxyTarget(requestLike({}, {}, { "x-target-url": "https://example.com/header" }))).toBe("https://example.com/header");
  });

  it("returns null when no target is supplied", () => {
    expect(getReverseProxyTarget(requestLike())).toBeNull();
  });
});
