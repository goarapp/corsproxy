import { describe, expect, it } from "vitest";
import { getTargetUrl, isTruthyQueryValue } from "./proxyTarget";

function requestLike(params: Record<string, string> = {}, query: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  return { params, query, headers } as never;
}

describe("proxy target URL resolution", () => {
  it("decodes a URL placed at the end of the proxy path", () => {
    const req = requestLike({ 0: "https://example.com/products?a=1&b=2" });
    expect(getTargetUrl(req)).toBe("https://example.com/products?a=1&b=2");
  });

  it("prefers the query URL when both query and path forms are present", () => {
    const req = requestLike({ 0: "https://path.example" }, { url: "https://query.example" });
    expect(getTargetUrl(req)).toBe("https://query.example");
  });

  it("forwards non-control query parameters to a path-based target", () => {
    const req = requestLike({ 0: "https://path.example/search" }, { q: "cors proxy", page: "2", apikey: "secret" });
    expect(getTargetUrl(req)).toBe("https://path.example/search?q=cors+proxy&page=2");
  });

  it("supports the legacy target URL header", () => {
    const req = requestLike({}, {}, { "x-target-url": "https://header.example" });
    expect(getTargetUrl(req)).toBe("https://header.example");
  });

  it("recognizes supported dynamic render flags", () => {
    expect(isTruthyQueryValue("true")).toBe(true);
    expect(isTruthyQueryValue("dynamic")).toBe(true);
    expect(isTruthyQueryValue("false")).toBe(false);
  });
});
