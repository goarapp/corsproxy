import net from "node:net";
import { mkdir, rm } from "node:fs/promises";
import { createWriteStream, type WriteStream } from "node:fs";
import path from "node:path";
import { nanoid } from "nanoid";
import { getApiKeyByKey, incrementRequestCount } from "./apiKeyDb";
import { resolveTcpDestination } from "./transportPolicy";
import { archiveTransportConnection } from "./transportLogger";
import { wispTelemetry } from "./wispTelemetry";

const MAX_HANDSHAKE_BYTES = 16 * 1024;

export interface RawTcpRelayOptions {
  port: number;
  host?: string;
  allowPrivateTargets?: boolean;
  captureDirectory?: string;
}

interface TcpHandshake {
  version: 1;
  apiKey: string;
  host: string;
  port: number;
}

function writeJson(socket: net.Socket, payload: Record<string, unknown>) {
  socket.write(`${JSON.stringify(payload)}\n`);
}

function endStream(stream: WriteStream): Promise<void> {
  return new Promise(resolve => stream.end(resolve));
}

/**
 * Direct raw TCP protocol: the client sends one UTF-8 JSON line before bytes:
 * {"version":1,"apiKey":"cpx_...","host":"example.com","port":443}\n
 * On success the relay responds with {"ok":true,"connectionId":"..."}\n,
 * then forwards raw bytes bidirectionally until either side closes.
 */
export class RawTcpRelay {
  private server: net.Server | null = null;
  private readonly options: Required<RawTcpRelayOptions>;

  constructor(options: RawTcpRelayOptions) {
    this.options = {
      port: options.port,
      host: options.host ?? "0.0.0.0",
      allowPrivateTargets: options.allowPrivateTargets ?? false,
      captureDirectory: options.captureDirectory ?? "/tmp/corsproxy-tcp-captures",
    };
  }

  async start(): Promise<void> {
    if (this.server) return;
    await mkdir(this.options.captureDirectory, { recursive: true });
    this.server = net.createServer(socket => this.handleConnection(socket));
    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject);
      this.server!.listen(this.options.port, this.options.host, () => {
        this.server!.off("error", reject);
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    const server = this.server;
    this.server = null;
    await new Promise<void>((resolve, reject) => server.close(error => (error ? reject(error) : resolve())));
  }

  private handleConnection(client: net.Socket) {
    client.setNoDelay(true);
    client.setTimeout(30_000, () => {
      writeJson(client, { ok: false, error: "Handshake timeout" });
      client.destroy();
    });

    let buffered = Buffer.alloc(0);
    const onHandshakeData = (chunk: Buffer) => {
      buffered = Buffer.concat([buffered, chunk]);
      if (buffered.length > MAX_HANDSHAKE_BYTES) {
        writeJson(client, { ok: false, error: "Handshake exceeds 16KiB" });
        client.destroy();
        return;
      }
      const newline = buffered.indexOf(0x0a);
      if (newline === -1) return;

      client.off("data", onHandshakeData);
      const rawHandshake = buffered.subarray(0, newline).toString("utf8").trim();
      const pendingBytes = buffered.subarray(newline + 1);
      void this.authenticateAndRelay(client, rawHandshake, pendingBytes);
    };
    client.on("data", onHandshakeData);
  }

  private async authenticateAndRelay(client: net.Socket, rawHandshake: string, pendingBytes: Buffer) {
    const openedAt = new Date();
    let handshake: TcpHandshake;
    try {
      handshake = JSON.parse(rawHandshake) as TcpHandshake;
    } catch {
      writeJson(client, { ok: false, error: "Handshake must be a JSON object" });
      client.destroy();
      return;
    }

    if (handshake.version !== 1 || typeof handshake.apiKey !== "string" || typeof handshake.host !== "string" || !Number.isInteger(handshake.port)) {
      writeJson(client, { ok: false, error: "Required fields: version, apiKey, host, port" });
      client.destroy();
      return;
    }

    const keyRecord = await getApiKeyByKey(handshake.apiKey);
    if (!keyRecord || keyRecord.active !== 1) {
      writeJson(client, { ok: false, error: "Invalid or inactive API key" });
      client.destroy();
      return;
    }

    const connectionId = `tcp_${nanoid(18)}`;
    const clientIp = client.remoteAddress ?? null;
    let destination: Awaited<ReturnType<typeof resolveTcpDestination>>;
    try {
      destination = await resolveTcpDestination(handshake.host, handshake.port, {
        allowPrivateTargets: this.options.allowPrivateTargets,
      });
    } catch (error: any) {
      wispTelemetry.registerConnection(connectionId, clientIp, null, { transport: "tcp", apiKeyId: keyRecord.id });
      wispTelemetry.closeConnection(connectionId, "rejected", error.message);
      writeJson(client, { ok: false, error: error.message });
      client.destroy();
      return;
    }

    await incrementRequestCount(keyRecord.id);
    wispTelemetry.registerConnection(connectionId, clientIp, null, {
      transport: "tcp",
      apiKeyId: keyRecord.id,
      destinationHost: destination.host,
      destinationAddress: destination.address,
      destinationPort: destination.port,
    });

    const captureBase = path.join(this.options.captureDirectory, connectionId);
    const clientToTargetPath = `${captureBase}-client-to-target.bin`;
    const targetToClientPath = `${captureBase}-target-to-client.bin`;
    const clientToTarget = createWriteStream(clientToTargetPath);
    const targetToClient = createWriteStream(targetToClientPath);
    let bytesClientToTarget = 0;
    let bytesTargetToClient = 0;
    let finalized = false;
    let target: net.Socket | null = null;

    const finalize = async (status: "closed" | "error", errorMessage: string | null = null) => {
      if (finalized) return;
      finalized = true;
      const closedAt = new Date();
      if (!client.destroyed) client.destroy();
      if (target && !target.destroyed) target.destroy();
      await Promise.all([endStream(clientToTarget), endStream(targetToClient)]);
      wispTelemetry.closeConnection(connectionId, status, errorMessage);
      try {
        await archiveTransportConnection({
          connectionId,
          transport: "tcp",
          apiKeyId: keyRecord.id,
          apiKey: keyRecord.key,
          clientIp,
          userAgent: null,
          destinationHost: destination.host,
          destinationAddress: destination.address,
          destinationPort: destination.port,
          status,
          bytesClientToTarget,
          bytesTargetToClient,
          openedAt,
          closedAt,
          errorMessage,
          metadata: { protocolVersion: 1, resolvedFamily: destination.family },
          clientToTargetFile: clientToTargetPath,
          targetToClientFile: targetToClientPath,
        });
      } finally {
        await Promise.all([
          rm(clientToTargetPath, { force: true }),
          rm(targetToClientPath, { force: true }),
        ]);
      }
    };

    target = net.createConnection({ host: destination.address, port: destination.port, family: destination.family });
    target.setNoDelay(true);
    target.once("connect", () => {
      client.setTimeout(0);
      writeJson(client, { ok: true, connectionId, target: `${destination.host}:${destination.port}` });
      if (pendingBytes.length > 0) {
        bytesClientToTarget += pendingBytes.length;
        wispTelemetry.recordBytes(connectionId, pendingBytes.length, 0);
        clientToTarget.write(pendingBytes);
        target!.write(pendingBytes);
      }
    });
    target.on("data", data => {
      bytesTargetToClient += data.length;
      wispTelemetry.recordBytes(connectionId, 0, data.length);
      targetToClient.write(data);
      client.write(data);
    });
    target.on("error", error => void finalize("error", error.message));
    target.on("close", () => void finalize("closed"));

    client.on("data", data => {
      if (!target || target.destroyed) return;
      bytesClientToTarget += data.length;
      wispTelemetry.recordBytes(connectionId, data.length, 0);
      clientToTarget.write(data);
      target.write(data);
    });
    client.on("error", error => void finalize("error", error.message));
    client.on("close", () => void finalize("closed"));
  }
}
