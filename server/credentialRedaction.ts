import { createHash } from "node:crypto";

/** Return a stable, non-reversible identifier for a bearer credential. */
export function credentialFingerprint(value: string): string {
  return `key_${createHash("sha256").update(value, "utf8").digest("hex").slice(0, 24)}`;
}
