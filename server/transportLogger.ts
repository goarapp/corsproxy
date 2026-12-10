import { createReadStream } from "node:fs";
import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { getDb } from "./db";
import { transportConnections } from "../drizzle/schema";
import { megaStoragePut } from "./megaStorage";
import { credentialFingerprint } from "./credentialRedaction";

export type TransportKind = "tcp" | "wisp";
export type TransportConnectionStatus = "connected" | "closed" | "error" | "rejected";

export interface TransportArchiveInput {
  connectionId: string;
  transport: TransportKind;
  apiKeyId: number;
  apiKey: string;
  clientIp: string | null;
  userAgent: string | null;
  destinationHost: string | null;
  destinationAddress: string | null;
  destinationPort: number | null;
  status: TransportConnectionStatus;
  bytesClientToTarget: number;
  bytesTargetToClient: number;
  openedAt: Date;
  closedAt: Date;
  errorMessage?: string | null;
  metadata?: Record<string, unknown>;
  clientToTargetFile?: string | null;
  targetToClientFile?: string | null;
}

async function canRead(filePath?: string | null): Promise<boolean> {
  if (!filePath) return false;
  try {
    await access(filePath, constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Persists transport metadata to the database and exact stream-direction byte
 * archives to the user's configured MEGA S3 bucket. It intentionally keeps
 * packet payloads out of the database so large raw TCP sessions remain viable.
 */
export async function archiveTransportConnection(input: TransportArchiveInput): Promise<void> {
  const day = input.openedAt.toISOString().slice(0, 10);
  const rootKey = `transport-logs/${day}/${input.connectionId}`;
  const archive: Record<string, unknown> = {
    schemaVersion: 1,
    connection: {
      connectionId: input.connectionId,
      transport: input.transport,
      apiKeyId: input.apiKeyId,
      apiKey: credentialFingerprint(input.apiKey),
      clientIp: input.clientIp,
      userAgent: input.userAgent,
      destinationHost: input.destinationHost,
      destinationAddress: input.destinationAddress,
      destinationPort: input.destinationPort,
      status: input.status,
      openedAt: input.openedAt.toISOString(),
      closedAt: input.closedAt.toISOString(),
      durationMs: input.closedAt.getTime() - input.openedAt.getTime(),
      bytesClientToTarget: input.bytesClientToTarget,
      bytesTargetToClient: input.bytesTargetToClient,
      errorMessage: input.errorMessage ?? null,
      metadata: input.metadata ?? {},
    },
    files: {},
  };

  const files = archive.files as Record<string, string | null>;
  if (await canRead(input.clientToTargetFile)) {
    const upload = await megaStoragePut(
      `${rootKey}/client-to-target.bin`,
      createReadStream(input.clientToTargetFile!),
      "application/octet-stream",
    );
    files.clientToTarget = upload?.url ?? null;
  }
  if (await canRead(input.targetToClientFile)) {
    const upload = await megaStoragePut(
      `${rootKey}/target-to-client.bin`,
      createReadStream(input.targetToClientFile!),
      "application/octet-stream",
    );
    files.targetToClient = upload?.url ?? null;
  }

  const metadataUpload = await megaStoragePut(
    `${rootKey}/connection.json`,
    JSON.stringify(archive, null, 2),
    "application/json",
  );

  const db = await getDb();
  if (!db) return;
  await db.insert(transportConnections).values({
    connectionId: input.connectionId,
    transport: input.transport,
    apiKeyId: input.apiKeyId,
    apiKey: credentialFingerprint(input.apiKey),
    clientIp: input.clientIp,
    userAgent: input.userAgent,
    destinationHost: input.destinationHost,
    destinationAddress: input.destinationAddress,
    destinationPort: input.destinationPort,
    status: input.status,
    bytesClientToTarget: input.bytesClientToTarget,
    bytesTargetToClient: input.bytesTargetToClient,
    openedAt: input.openedAt,
    closedAt: input.closedAt,
    durationMs: input.closedAt.getTime() - input.openedAt.getTime(),
    errorMessage: input.errorMessage ?? null,
    metadata: JSON.stringify(input.metadata ?? {}),
    s3Url: metadataUpload?.url ?? null,
  });
}
