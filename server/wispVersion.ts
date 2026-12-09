import type { IncomingMessage } from "node:http";

export type WispVersion = 1 | 2;

export function normalizeWispRequestPath(request: IncomingMessage, pathname: string): void {
  request.url = pathname.endsWith("/") ? pathname : `${pathname}/`;
}

/**
 * Select the upstream Wisp protocol version at the HTTP upgrade boundary.
 *
 * wisp-js selects v2 from the presence of Sec-WebSocket-Protocol while its
 * server option enables v2. Browser clients cannot reliably add arbitrary
 * headers, so corsproxy accepts an explicit version query parameter and
 * translates it into the signal expected by wisp-js.
 */
export function applyWispVersionSelection(request: IncomingMessage, requestedVersion: string | null): WispVersion {
  const normalized = requestedVersion?.trim();

  if (normalized === "1") {
    delete request.headers["sec-websocket-protocol"];
    return 1;
  }

  if (normalized === "2") {
    if (!request.headers["sec-websocket-protocol"]) {
      request.headers["sec-websocket-protocol"] = "wisp-v2";
    }
    return 2;
  }

  return request.headers["sec-websocket-protocol"] ? 2 : 1;
}
