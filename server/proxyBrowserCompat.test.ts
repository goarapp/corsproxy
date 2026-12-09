import { describe, expect, it } from "vitest";
import { registerProxyBrowserCompatRoutes } from "./proxyBrowserCompat";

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
});
