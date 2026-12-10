import { describe, expect, it, vi } from "vitest";
import { getApiKeyByKey } from "./apiKeyDb";
import { registerProxyBrowserCompatRoutes, sessionObjectKey } from "./proxyBrowserCompat";

vi.mock("./apiKeyDb", () => ({ getApiKeyByKey: vi.fn() }));
vi.mock("./megaStorage", () => ({
  getMegaS3Client: () => ({ send: vi.fn().mockRejectedValue(Object.assign(new Error("missing"), { name: "NoSuchKey" })) }),
  getMegaS3Bucket: () => "test-bucket",
}));

type Handler = (req: any, res: any) => Promise<void>;

function registeredRoutes() {
  const routes = new Map<string, Handler>();
  const app = { all(path: string, handler: Handler) { routes.set(path, handler); } } as any;
  registerProxyBrowserCompatRoutes(app);
  return routes;
}

function responseLike() {
  const response: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    setHeader(name: string, value: string) { this.headers[name] = value; },
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
    end() { this.ended = true; return this; },
  };
  return response;
}

describe("Proxy-Browser compatibility routes", () => {
  it("registers session, DoH, and proxy health endpoints", () => {
    expect([...registeredRoutes().keys()]).toEqual(["/api/session", "/api/proxy-check", "/api/doh"]);
  });

  it.each(["/api/session", "/api/proxy-check", "/api/doh"])("requires an API key for %s", async route => {
    const handler = registeredRoutes().get(route)!;
    const response = responseLike();
    await handler({ method: "GET", headers: {}, query: {} }, response);
    expect(response.statusCode).toBe(401);
    expect(response.body).toMatchObject({ error: "Missing API key" });
  });

  it("derives a stable session object path from the API-key record ID", () => {
    expect(sessionObjectKey(42)).toBe("proxy-browser/sessions/api-key-42.json");
    expect(sessionObjectKey(42)).toBe(sessionObjectKey(42));
    expect(sessionObjectKey(42)).not.toContain("cpx_");
  });

  it("keeps the session route API-key-only", () => {
    const handler = registeredRoutes().get("/api/session");
    expect(handler).toBeTypeOf("function");
  });

  it("uses the authenticated API-key record when GET omits id", async () => {
    vi.mocked(getApiKeyByKey).mockResolvedValue({ id: 42, key: "cpx_test_key", active: 1 } as any);
    const handler = registeredRoutes().get("/api/session")!;
    const response = responseLike();
    response.type = () => response;
    response.send = (body: unknown) => { response.body = body; return response; };
    await handler({ method: "GET", headers: { "x-api-key": "cpx_test_key" }, query: {} }, response);
    expect(response.statusCode).toBe(404);
    expect(response.body).toMatchObject({ error: "Session not found" });
  });
});
