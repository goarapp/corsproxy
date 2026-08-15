import { describe, expect, it, vi } from "vitest";
import { convertContent, extractContent, getCachedResponse, setCachedResponse } from "./proxyFeatures";

describe("corsproxy.io-compatible proxy features", () => {
  it("extracts structured JSON using selectors and strips unwanted nodes", () => {
    const result = extractContent(
      "<html><head><title>Example</title></head><body><article><h1>Hello</h1><p>World</p><div class=\"ads\">Remove me</div></article></body></html>",
      { selector: "article", strip: ".ads", format: "json" },
    );

    expect(result.contentType).toContain("application/json");
    const payload = JSON.parse(result.body.toString("utf8"));
    expect(payload.title).toBe("Example");
    expect(payload.items.some((item: { text: string }) => item.text.includes("Hello"))).toBe(true);
    expect(payload.items.some((item: { text: string }) => item.text.includes("Remove me"))).toBe(false);
  });

  it("returns plain text extraction with maxChars", () => {
    const result = extractContent("<body><p>alpha beta gamma</p></body>", { format: "text", maxChars: 5 });
    expect(result.contentType).toContain("text/plain");
    expect(result.body.toString("utf8")).toBe("alpha");
  });

  it("converts CSV to JSON", async () => {
    const result = await convertContent(Buffer.from("name,score\nAda,10\n"), "csv", "json");
    expect(result.contentType).toContain("application/json");
    expect(JSON.parse(result.body.toString("utf8"))).toEqual([{ name: "Ada", score: "10" }]);
  });

  it("converts XML and RSS-shaped documents to JSON", async () => {
    const xml = await convertContent(Buffer.from("<feed><item><title>News</title></item></feed>"), "xml", "json");
    expect(JSON.parse(xml.body.toString("utf8"))).toEqual({ feed: { item: { title: "News" } } });

    const rss = await convertContent(Buffer.from("<rss><channel><item><title>Headline</title></item></channel></rss>"), "rss", "json");
    expect(JSON.parse(rss.body.toString("utf8"))).toEqual({
      rss: { channel: { item: { title: "Headline" } } },
    });
  });

  it("stores and expires cached responses according to TTL", () => {
    vi.useFakeTimers();
    const key = `test-${Date.now()}`;
    setCachedResponse(key, 5, Buffer.from("cached"), "text/plain", { etag: "1" });
    expect(getCachedResponse(key)?.bodyBytes.toString()).toBe("cached");

    vi.advanceTimersByTime(5001);
    expect(getCachedResponse(key)).toBeNull();
    vi.useRealTimers();
  });
});
