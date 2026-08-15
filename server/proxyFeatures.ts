import { parseStringPromise } from "xml2js";
import { parse as parseCsv } from "csv-parse/sync";
import * as cheerio from "cheerio";
type CheerioElement = any;

// In-memory cache for TTL responses: key -> { expiresAt, bodyBytes, contentType, headers }
const cache = new Map<string, { expiresAt: number; bodyBytes: Buffer; contentType: string; headers: Record<string, string> }>();

export function getCachedResponse(cacheKey: string) {
  const cached = cache.get(cacheKey);
  if (!cached) return null;
  if (Date.now() > cached.expiresAt) {
    cache.delete(cacheKey);
    return null;
  }
  return cached;
}

export function setCachedResponse(cacheKey: string, ttlSeconds: number, bodyBytes: Buffer, contentType: string, headers: Record<string, string>) {
  if (ttlSeconds <= 0) return;
  const expiresAt = Date.now() + ttlSeconds * 1000;
  cache.set(cacheKey, { expiresAt, bodyBytes, contentType, headers });
}

export async function convertContent(
  rawBuffer: Buffer,
  inputFormat: string,
  outputFormat: string,
): Promise<{ body: Buffer; contentType: string }> {
  const text = rawBuffer.toString("utf8");

  if (outputFormat.toLowerCase() === "json") {
    let parsedData: unknown = null;
    const format = inputFormat.toLowerCase();

    if (format === "csv") {
      parsedData = parseCsv(text, { columns: true, skip_empty_lines: true });
    } else if (format === "xml" || format === "rss") {
      parsedData = await parseStringPromise(text, { explicitArray: false, ignoreAttrs: false });
    } else {
      try {
        parsedData = JSON.parse(text);
      } catch {
        parsedData = { raw: text };
      }
    }

    const jsonStr = JSON.stringify(parsedData, null, 2);
    return {
      body: Buffer.from(jsonStr, "utf8"),
      contentType: "application/json; charset=utf-8",
    };
  }

  return { body: rawBuffer, contentType: "text/plain; charset=utf-8" };
}

export function extractContent(
  html: string,
  params: {
    selector?: string;
    titleSelector?: string;
    bylineSelector?: string;
    strip?: string;
    format?: string;
    maxChars?: number;
  },
): { body: Buffer; contentType: string } {
  const $ = cheerio.load(html);

  if (params.strip) {
    const selectors = params.strip.split(",").map(s => s.trim()).filter(Boolean);
    for (const sel of selectors) {
      $(sel).remove();
    }
  }

  const format = (params.format || "json").toLowerCase();

  if (format === "text") {
    const targetSelector = params.selector || "body";
    let text = $(targetSelector).text().replace(/\s+/g, " ").trim();
    if (params.maxChars && params.maxChars > 0) {
      text = text.slice(0, params.maxChars);
    }
    return {
      body: Buffer.from(text, "utf8"),
      contentType: "text/plain; charset=utf-8",
    };
  }

  // JSON structured extraction
  const results: Array<Record<string, string>> = [];
  const primarySelector = params.selector || "p, h1, h2, h3, a";

  $(primarySelector).each((_: number, el: CheerioElement) => {
    const itemText = $(el).text().replace(/\s+/g, " ").trim();
    if (itemText) {
      const entry: Record<string, string> = { text: itemText };
      const href = $(el).attr("href");
      if (href) entry.href = href;
      results.push(entry);
    }
  });

  const pageTitle = params.titleSelector ? $(params.titleSelector).first().text().trim() : $("title").text().trim();
  const byline = params.bylineSelector ? $(params.bylineSelector).first().text().trim() : undefined;

  const payload: Record<string, any> = {
    title: pageTitle || null,
    ...(byline ? { byline } : {}),
    items: results,
  };

  let jsonStr = JSON.stringify(payload, null, 2);
  if (params.maxChars && params.maxChars > 0 && jsonStr.length > params.maxChars) {
    jsonStr = jsonStr.slice(0, params.maxChars);
  }

  return {
    body: Buffer.from(jsonStr, "utf8"),
    contentType: "application/json; charset=utf-8",
  };
}

