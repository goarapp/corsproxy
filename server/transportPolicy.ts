import net from "node:net";
import { lookup } from "node:dns/promises";

export interface ResolvedTcpDestination {
  host: string;
  address: string;
  family: 4 | 6;
  port: number;
}

function isPrivateIpv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPrivateIp(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) return isPrivateIpv4(address);
  if (family === 6) {
    const normalized = address.toLowerCase();
    return normalized === "::1" || normalized === "::" || normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe80:");
  }
  return true;
}

export async function resolveTcpDestination(
  host: string,
  port: number,
  options: { allowPrivateTargets?: boolean } = {},
): Promise<ResolvedTcpDestination> {
  const cleanHost = host.trim().replace(/^\[/, "").replace(/\]$/, "");
  if (!cleanHost || cleanHost.length > 253) throw new Error("Invalid destination host");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Destination port must be between 1 and 65535");

  const addresses = await lookup(cleanHost, { all: true, verbatim: true });
  const candidate = addresses.find(item => options.allowPrivateTargets || !isPrivateIp(item.address));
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
