import net from "node:net";
import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";

export interface ResolvedTcpDestination {
  host: string;
  address: string;
  family: 4 | 6;
  port: number;
}

const HTTP_PROTOCOLS = new Set(["http:", "https:"]);

/**
 * A destination is safe for the public relay only when its resolved address is
 * classified as an actual unicast address. ipaddr.js classifies loopback,
 * RFC1918, link-local, CGNAT, documentation, multicast, unspecified, and
 * reserved ranges separately, so they are all denied by this allowlist.
 */
export function isPublicRoutableAddress(address: string): boolean {
  try {
    const parsed = ipaddr.parse(address);
    if (parsed.kind() === "ipv6") {
      const ipv6 = parsed as ipaddr.IPv6;
      if (ipv6.isIPv4MappedAddress()) {
        return ipv6.toIPv4Address().range() === "unicast";
      }
    }
    return parsed.range() === "unicast";
  } catch {
    return false;
  }
}

function normalizeHost(host: string): string {
  const cleanHost = host.trim().replace(/^\[/, "").replace(/\]$/, "");
  if (!cleanHost || cleanHost.length > 253 || /[\s\u0000-\u001f\u007f]/.test(cleanHost)) {
    throw new Error("Invalid destination host");
  }
  return cleanHost;
}

function validatePort(port: number): void {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Destination port must be between 1 and 65535");
  }
}

/** Resolve a hostname and retain only a public address for the outbound socket. */
export async function resolveTcpDestination(
  host: string,
  port: number,
  options: { allowPrivateTargets?: boolean } = {},
): Promise<ResolvedTcpDestination> {
  const cleanHost = normalizeHost(host);
  validatePort(port);

  const addresses = await lookup(cleanHost, { all: true, verbatim: true });
  const candidate = addresses.find(item => options.allowPrivateTargets || isPublicRoutableAddress(item.address));
  if (!candidate) {
    throw new Error("Destination resolves only to private or reserved network addresses");
  }

  return {
    host: cleanHost,
    address: candidate.address,
    family: candidate.family as 4 | 6,
    port,
  };
}

/**
 * Validate an HTTP(S) target before fetch or Chromium navigation. The same
 * public-unicast rule is used by HTTP, Wisp, and direct TCP transports.
 */
export async function resolvePublicHttpDestination(target: URL): Promise<ResolvedTcpDestination> {
  if (!HTTP_PROTOCOLS.has(target.protocol)) {
    throw new Error("Target URL must use http or https");
  }

  const port = target.port ? Number(target.port) : target.protocol === "https:" ? 443 : 80;
  return resolveTcpDestination(target.hostname, port);
}
