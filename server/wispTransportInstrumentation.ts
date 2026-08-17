import type { Duplex } from "node:stream";
import { server as wisp } from "@mercuryworkshop/wisp-js";
import { wispTelemetry } from "./wispTelemetry";

export interface WispStreamDestination {
  streamId: number;
  protocol: "tcp" | "udp";
  host: string;
  port: number;
  address: string | null;
  openedAt: string;
  closedAt: string | null;
  errorMessage: string | null;
}

interface WispConnectionContext {
  connectionId: string;
  destinations: Map<number, WispStreamDestination>;
}

type WispUpgradeSocket = Pick<Duplex, "on"> & object;

const contexts = new WeakMap<WispUpgradeSocket, WispConnectionContext>();
let instrumentationInstalled = false;

function getUnderlyingSocket(connection: any): WispUpgradeSocket | null {
  const socket = connection?.ws?.ws?._socket;
  return socket && typeof socket.on === "function" ? socket as WispUpgradeSocket : null;
}

export function installWispStreamInstrumentation(): void {
  if (instrumentationInstalled) return;

  const prototype = ((wisp as any).ServerConnection as { prototype: any }).prototype;
  const originalCreateStream = prototype.create_stream;
  const originalCloseStream = prototype.close_stream;

  prototype.create_stream = function createStreamWithTelemetry(this: any, streamId: number, type: number, hostname: string, port: number) {
    const socket = getUnderlyingSocket(this);
    const context = socket ? contexts.get(socket) : undefined;
    const cleanHost = hostname.trim();
    const protocol = type === 0x01 ? "tcp" : "udp";

    if (context) {
      const destination: WispStreamDestination = {
        streamId,
        protocol,
        host: cleanHost,
        port,
        address: null,
        openedAt: new Date().toISOString(),
        closedAt: null,
        errorMessage: null,
      };
      context.destinations.set(streamId, destination);
      wispTelemetry.registerWispStream(context.connectionId, destination);
    }

    const result = originalCreateStream.call(this, streamId, type, hostname, port);
    const stream = this.streams?.[streamId];
    if (context && stream?.setup && !stream.__corsproxySetupWrapped) {
      const originalSetup = stream.setup.bind(stream);
      stream.__corsproxySetupWrapped = true;
      stream.setup = async () => {
        try {
          await originalSetup();
          const destination = context.destinations.get(streamId);
          const address = stream.socket?.socket?.remoteAddress;
          if (destination && typeof address === "string") {
            destination.address = address;
            wispTelemetry.updateWispStreamAddress(context.connectionId, streamId, address);
          }
        } catch (error) {
          const destination = context.destinations.get(streamId);
          if (destination) {
            destination.errorMessage = error instanceof Error ? error.message : String(error);
          }
          throw error;
        }
      };
    }
    return result;
  };

  prototype.close_stream = async function closeStreamWithTelemetry(this: any, streamId: number, ...args: unknown[]) {
    const socket = getUnderlyingSocket(this);
    const context = socket ? contexts.get(socket) : undefined;
    try {
      return await originalCloseStream.call(this, streamId, ...args);
    } finally {
      const destination = context?.destinations.get(streamId);
      if (context && destination && !destination.closedAt) {
        destination.closedAt = new Date().toISOString();
        wispTelemetry.closeWispStream(context.connectionId, streamId);
      }
    }
  };

  instrumentationInstalled = true;
}

export function registerWispConnectionSocket(socket: WispUpgradeSocket, connectionId: string): void {
  contexts.set(socket, { connectionId, destinations: new Map() });
}

export function getWispStreamDestinations(socket: WispUpgradeSocket): WispStreamDestination[] {
  return Array.from(contexts.get(socket)?.destinations.values() ?? []).map(destination => ({ ...destination }));
}

export function clearWispConnectionSocket(socket: WispUpgradeSocket): void {
  contexts.delete(socket);
}
