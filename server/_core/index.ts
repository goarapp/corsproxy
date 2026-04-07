import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { getApiKeyByKey, incrementRequestCount } from "../apiKeyDb";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // ── CORS Proxy Endpoint ──────────────────────────────────────────────
  app.all("/api/proxy", async (req, res) => {
    // Handle CORS preflight
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-api-key, x-target-url");
      res.setHeader("Access-Control-Max-Age", "86400");
      res.status(204).send();
      return;
    }

    try {
      // Extract API key from header or query
      const apiKey =
        (req.headers["x-api-key"] as string) ||
        (req.query.apikey as string);

      if (!apiKey) {
        res.status(401).json({
          error: "Missing API key",
          message: "Provide your API key via the x-api-key header or ?apikey= query parameter.",
        });
        return;
      }

      // Validate API key
      const keyRecord = await getApiKeyByKey(apiKey);
      if (!keyRecord || keyRecord.active !== 1) {
        res.status(403).json({
          error: "Invalid or inactive API key",
          message: "The provided API key is not valid or has been deactivated.",
        });
        return;
      }

      // Extract target URL
      const targetUrl = (req.query.url as string) || (req.headers["x-target-url"] as string);
      if (!targetUrl) {
        res.status(400).json({
          error: "Missing target URL",
          message: "Provide the target URL via the ?url= query parameter or x-target-url header.",
        });
        return;
      }

      // Validate URL
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(targetUrl);
      } catch {
        res.status(400).json({
          error: "Invalid URL",
          message: "The provided target URL is not a valid URL.",
        });
        return;
      }

      // Build headers for the proxied request (filter out hop-by-hop headers)
      const hopByHopHeaders = new Set([
        "host",
        "connection",
        "keep-alive",
        "proxy-authenticate",
        "proxy-authorization",
        "te",
        "trailers",
        "transfer-encoding",
        "upgrade",
        "x-api-key",
        "x-target-url",
      ]);

      const proxyHeaders: Record<string, string> = {};
      for (const [key, value] of Object.entries(req.headers)) {
        if (!hopByHopHeaders.has(key.toLowerCase()) && typeof value === "string") {
          proxyHeaders[key] = value;
        }
      }

      // Determine method and body
      const method = (req.query.method as string)?.toUpperCase() || req.method;
      const hasBody = ["POST", "PUT", "PATCH"].includes(method);

      const fetchOptions: RequestInit = {
        method,
        headers: proxyHeaders,
        redirect: "follow",
      };

      if (hasBody && req.body) {
        if (typeof req.body === "string") {
          fetchOptions.body = req.body;
        } else {
          fetchOptions.body = JSON.stringify(req.body);
          if (!proxyHeaders["content-type"]) {
            proxyHeaders["content-type"] = "application/json";
          }
        }
      }

      // Make the proxied request
      const response = await fetch(parsedUrl.toString(), fetchOptions);

      // Increment request count (fire and forget)
      incrementRequestCount(keyRecord.id).catch(() => {});

      // Set CORS headers
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-api-key, x-target-url");
      res.setHeader("Access-Control-Expose-Headers", "*");

      // Forward response status and headers
      res.status(response.status);

      const skipHeaders = new Set(["content-encoding", "transfer-encoding", "content-length"]);
      response.headers.forEach((value, key) => {
        if (!skipHeaders.has(key.toLowerCase())) {
          res.setHeader(key, value);
        }
      });

      // Stream the response body
      const body = await response.arrayBuffer();
      res.send(Buffer.from(body));
    } catch (error: any) {
      res.status(502).json({
        error: "Proxy error",
        message: error?.message || "An error occurred while proxying the request.",
      });
    }
  });

  // OAuth callback under /api/oauth/callback
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
