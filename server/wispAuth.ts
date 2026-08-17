import { getApiKeyByKey } from "./apiKeyDb";

type ApiKeyRecord = NonNullable<Awaited<ReturnType<typeof getApiKeyByKey>>>;

export type WispUpgradeAuthorization =
  | { ok: true; keyRecord: ApiKeyRecord }
  | { ok: false; status: 401 | 403 | 503; error: string };

interface WispUpgradeRequest {
  url?: string;
  headers: Record<string, string | string[] | undefined>;
}

export async function authorizeWispUpgrade(request: WispUpgradeRequest): Promise<WispUpgradeAuthorization> {
  const requestUrl = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  const headerApiKey = typeof request.headers["x-api-key"] === "string" ? request.headers["x-api-key"] : null;
  const apiKey = requestUrl.searchParams.get("apikey") || headerApiKey;

  if (!apiKey) {
    return { ok: false, status: 401, error: "Missing API key" };
  }

  try {
    const keyRecord = await getApiKeyByKey(apiKey);
    if (!keyRecord || keyRecord.active !== 1) {
      return { ok: false, status: 403, error: "Invalid or inactive API key" };
    }
    return { ok: true, keyRecord };
  } catch {
    return { ok: false, status: 503, error: "API key validation is temporarily unavailable" };
  }
}

interface UpgradeRejectionSocket {
  write(chunk: string): unknown;
  destroy(): unknown;
}

export function rejectWispUpgrade(socket: UpgradeRejectionSocket, rejection: Exclude<WispUpgradeAuthorization, { ok: true }>): void {
  const statusText = rejection.status === 401 ? "Unauthorized" : rejection.status === 403 ? "Forbidden" : "Service Unavailable";
  const body = JSON.stringify({ error: rejection.error });
  socket.write(
    `HTTP/1.1 ${rejection.status} ${statusText}\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`,
  );
  socket.destroy();
}

export async function authenticateAndRouteWispUpgrade(
  request: WispUpgradeRequest,
  socket: UpgradeRejectionSocket,
  onAuthorized: (keyRecord: ApiKeyRecord) => Promise<void> | void,
): Promise<boolean> {
  const authorization = await authorizeWispUpgrade(request);
  if (!authorization.ok) {
    rejectWispUpgrade(socket, authorization);
    return false;
  }

  await onAuthorized(authorization.keyRecord);
  return true;
}
