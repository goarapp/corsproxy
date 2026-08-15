import type { Request } from "express";

export function getPathTargetUrl(req: Pick<Request, "params">): string | null {
  const wildcard = req.params?.[0];
  if (typeof wildcard !== "string" || wildcard.length === 0) return null;
  try {
    return decodeURIComponent(wildcard);
  } catch {
    return wildcard;
  }
}

export function getTargetUrl(req: Pick<Request, "params" | "query" | "headers">): string | null {
  const queryUrl = typeof req.query.url === "string" ? req.query.url : null;
  if (queryUrl) return queryUrl;

  const pathUrl = getPathTargetUrl(req);
  if (pathUrl) {
    const controlParams = new Set([
      "apikey",
      "url",
      "render",
      "dynamic",
      "waitMs",
      "method",
      "extract",
      "selector",
      "titleSelector",
      "bylineSelector",
      "strip",
      "format",
      "maxChars",
      "reqHeaders",
      "resHeaders",
      "ttl",
      "input",
      "output"
    ]);
    const targetQuery = new URLSearchParams();
    for (const [key, value] of Object.entries(req.query)) {
      if (controlParams.has(key)) continue;
      if (typeof value === "string") targetQuery.append(key, value);
      else if (Array.isArray(value)) {
        for (const item of value) targetQuery.append(key, String(item));
      }
    }
    const suffix = targetQuery.toString();
    if (suffix) return `${pathUrl}${pathUrl.includes("?") ? "&" : "?"}${suffix}`;
    return pathUrl;
  }

  const headerUrl = typeof req.headers["x-target-url"] === "string" ? req.headers["x-target-url"] : null;
  return headerUrl;
}

export function isTruthyQueryValue(value: unknown): boolean {
  return ["1", "true", "yes", "on", "dynamic"].includes(String(value ?? "").toLowerCase());
}
