import { describe, expect, it } from "vitest";
import { parseHeaderParam, applyRequestHeaders, applyResponseHeaders } from "./headerRewrites";

describe("corsproxy.io header rewrites", () => {
  it("parses header override strings correctly", () => {
    const parsed = parseHeaderParam(["accept:application/json", "authorization:", "x-custom: hello world "]);
    expect(parsed).toEqual([
      { name: "accept", value: "application/json", remove: false },
      { name: "authorization", value: "", remove: true },
      { name: "x-custom", value: "hello world", remove: false },
    ]);
  });

  it("applies request header overrides and removals", () => {
    const base = { "user-agent": "test", accept: "text/html" };
    const updated = applyRequestHeaders(base, ["accept:application/json", "user-agent:"]);
    expect(updated).toEqual({ accept: "application/json" });
  });

  it("applies response header overrides and removals", () => {
    const skip = new Set(["content-length"]);
    const { setHeaders, removeHeaders } = applyResponseHeaders(["cache-control:no-cache", "x-frame-options:"], skip);
    expect(setHeaders).toEqual({ "cache-control": "no-cache" });
    expect(removeHeaders.has("x-frame-options")).toBe(true);
  });
});
