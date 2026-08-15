export function parseHeaderParam(rawValues: unknown): Array<{ name: string; value: string; remove: boolean }> {
  const entries: Array<{ name: string; value: string; remove: boolean }> = [];
  const list = Array.isArray(rawValues) ? rawValues : [rawValues];

  for (const item of list) {
    if (typeof item !== "string") continue;
    const colonIdx = item.indexOf(":");
    if (colonIdx === -1) {
      // If no colon, treat as header name with empty value (remove)
      const name = item.trim().toLowerCase();
      if (name) entries.push({ name, value: "", remove: true });
    } else {
      const name = item.slice(0, colonIdx).trim().toLowerCase();
      const value = item.slice(colonIdx + 1).trim();
      if (name) {
        entries.push({ name, value, remove: value === "" });
      }
    }
  }

  return entries;
}

export function applyRequestHeaders(
  baseHeaders: Record<string, string>,
  reqHeadersParam: unknown,
): Record<string, string> {
  const result = { ...baseHeaders };
  const overrides = parseHeaderParam(reqHeadersParam);

  for (const { name, value, remove } of overrides) {
    if (remove) {
      delete result[name];
    } else {
      result[name] = value;
    }
  }

  return result;
}

export function applyResponseHeaders(
  resHeadersParam: unknown,
  skipHeaders: Set<string>,
): {
  setHeaders: Record<string, string>;
  removeHeaders: Set<string>;
} {
  const setHeaders: Record<string, string> = {};
  const removeHeaders = new Set<string>();
  const overrides = parseHeaderParam(resHeadersParam);

  for (const { name, value, remove } of overrides) {
    if (skipHeaders.has(name)) continue;
    if (remove) {
      removeHeaders.add(name);
    } else {
      setHeaders[name] = value;
    }
  }

  return { setHeaders, removeHeaders };
}
