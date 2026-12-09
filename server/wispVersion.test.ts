import { describe, expect, it } from "vitest";
import { applyWispVersionSelection, normalizeWispRequestPath } from "./wispVersion";

function request(headers: Record<string, string> = {}) {
  return { headers } as any;
}

describe("Wisp version selection", () => {
  it("forces v1 by removing a v2 subprotocol", () => {
    const req = request({ "sec-websocket-protocol": "wisp-v2" });
    expect(applyWispVersionSelection(req, "1")).toBe(1);
    expect(req.headers["sec-websocket-protocol"]).toBeUndefined();
  });

  it("makes the explicit v2 query parameter visible to wisp-js", () => {
    const req = request();
    expect(applyWispVersionSelection(req, "2")).toBe(2);
    expect(req.headers["sec-websocket-protocol"]).toBe("wisp-v2");
  });

  it("preserves an existing client subprotocol when selecting v2", () => {
    const req = request({ "sec-websocket-protocol": "wisp-v2" });
    expect(applyWispVersionSelection(req, null)).toBe(2);
    expect(req.headers["sec-websocket-protocol"]).toBe("wisp-v2");
  });

  it("uses v1 when no explicit version or subprotocol is supplied", () => {
    const req = request();
    expect(applyWispVersionSelection(req, null)).toBe(1);
  });

  it("removes query parameters from the pathname passed to wisp-js", () => {
    const req = request();
    req.url = "/wisp/?apikey=cpx_test&version=2";
    normalizeWispRequestPath(req, "/wisp/");
    expect(req.url).toBe("/wisp/");
  });
});
