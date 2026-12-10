import type { Express, Request, Response } from "express";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getApiKeyByKey } from "./apiKeyDb";
import { resolvePublicHttpDestination } from "./transportPolicy";
import { getMegaS3Client, getMegaS3Bucket } from "./megaStorage";

const DOH_TYPES = new Set(["A", "AAAA", "TXT", "CNAME", "MX", "NS", "HTTPS"]);

type ApiKeyRecord = NonNullable<Awaited<ReturnType<typeof getApiKeyByKey>>>;

async function authenticateApiKey(req: Request, res: Response): Promise<ApiKeyRecord | null> {
  const apiKey = (req.headers["x-api-key"] as string) || (req.query.apikey as string);
  if (!apiKey) {
    res.status(401).json({ error: "Missing API key", message: "Provide x-api-key or ?apikey=." });
    return null;
  }
  try {
    const key = await getApiKeyByKey(apiKey);
    if (!key || key.active !== 1) {
      res.status(403).json({ error: "Invalid or inactive API key" });
      return null;
    }
    return key;
  } catch {
    res.status(503).json({ error: "API key validation unavailable" });
    return null;
  }
}

async function requireApiKey(req: Request, res: Response): Promise<boolean> {
  return Boolean(await authenticateApiKey(req, res));
}

function sendCors(res: Response): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, PUT, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-api-key");
  res.setHeader("Cache-Control", "no-store");
}

export function sessionObjectKey(apiKeyId: number): string {
  return `proxy-browser/sessions/api-key-${apiKeyId}.json`;
}

async function readObjectBody(body: unknown): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  if (typeof (body as { transformToByteArray?: () => Promise<Uint8Array> }).transformToByteArray === "function") {
    return Buffer.from(await (body as { transformToByteArray: () => Promise<Uint8Array> }).transformToByteArray());
  }
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Buffer | Uint8Array | string>) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

async function sessionHandler(req: Request, res: Response): Promise<void> {
  sendCors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  const apiKey = await authenticateApiKey(req, res);
  if (!apiKey) return;

  if (req.query.health === "1") {
    const configured = Boolean(process.env.MEGA_S3_ENDPOINT && process.env.MEGA_S3_ACCESS_KEY && process.env.MEGA_S3_SECRET_KEY);
    res.json({ ok: true, configured, provider: "corsproxy-mega-s3" });
    return;
  }

  const key = sessionObjectKey(apiKey.id);
  try {
    if (req.method === "PUT") {
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));
      if (body.length > 10 * 1024 * 1024) { res.status(413).json({ error: "Session exceeds 10 MB" }); return; }
      const client = getMegaS3Client();
      await client.send(new (await import("@aws-sdk/client-s3")).PutObjectCommand({
        Bucket: getMegaS3Bucket(), Key: key, Body: body, ContentType: "application/json",
      }));
      res.status(204).end();
      return;
    }
    const object = await getMegaS3Client().send(new GetObjectCommand({ Bucket: getMegaS3Bucket(), Key: key }));
    const body = await readObjectBody(object.Body);
    res.type("application/json").send(body);
  } catch (error: any) {
    if (error?.name === "NoSuchKey" || error?.$metadata?.httpStatusCode === 404) {
      res.status(404).json({ error: "Session not found" });
      return;
    }
    console.error("[ProxyBrowser] session storage failed", error);
    res.status(503).json({ error: "Session storage unavailable" });
  }
}

async function proxyCheckHandler(req: Request, res: Response): Promise<void> {
  sendCors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (!(await requireApiKey(req, res))) return;
  const target = String(req.query.url || "").trim();
  let parsed: URL;
  try { parsed = new URL(target); } catch { res.status(400).json({ ok: false, error: "Invalid URL" }); return; }
  if (!["http:", "https:", "ws:", "wss:"].includes(parsed.protocol)) {
    res.status(400).json({ ok: false, error: "Unsupported protocol" }); return;
  }
  try { await resolvePublicHttpDestination(new URL(parsed.href.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:"))); }
  catch (error: any) { res.status(403).json({ ok: false, error: error?.message || "Target blocked" }); return; }
  const started = Date.now();
  const probe = parsed.href.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const upstream = await fetch(probe, { method: "HEAD", redirect: "manual", signal: controller.signal, headers: { "User-Agent": "corsproxy-ProxyBrowser/1.0" } });
    res.json({ ok: upstream.status < 500, status: upstream.status, latencyMs: Date.now() - started, target: parsed.href });
  } catch (error: any) {
    res.json({ ok: false, status: 0, latencyMs: Date.now() - started, error: error?.message || String(error), target: parsed.href });
  } finally { clearTimeout(timer); }
}

async function dohHandler(req: Request, res: Response): Promise<void> {
  sendCors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (!(await requireApiKey(req, res))) return;
  const name = String(req.query.name || "").trim();
  const type = String(req.query.type || "A").toUpperCase();
  if (!name || name.length > 253 || !/^[a-zA-Z0-9._-]+$/.test(name) || !DOH_TYPES.has(type)) {
    res.status(400).json({ error: "Invalid DNS query" }); return;
  }
  const urls = [
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
    `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`,
  ];
  try {
    const result = await Promise.any(urls.map(url => fetch(url, { headers: { Accept: "application/dns-json" } }).then(r => {
      if (!r.ok) throw new Error(`DNS upstream HTTP ${r.status}`);
      return r.json();
    })));
    res.setHeader("Cache-Control", "public, max-age=60");
    res.json(result);
  } catch { res.status(502).json({ error: "All DoH upstreams failed" }); }
}

export function registerProxyBrowserCompatRoutes(app: Express): void {
  app.all("/api/session", sessionHandler);
  app.all("/api/proxy-check", proxyCheckHandler);
  app.all("/api/doh", dohHandler);
}
