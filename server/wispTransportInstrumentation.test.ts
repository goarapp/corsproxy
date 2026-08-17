import { server as wisp } from "@mercuryworkshop/wisp-js";
import { afterEach, describe, expect, it } from "vitest";
import { wispTelemetry } from "./wispTelemetry";
import {
  clearWispConnectionSocket,
  getWispStreamDestinations,
  installWispStreamInstrumentation,
  registerWispConnectionSocket,
} from "./wispTransportInstrumentation";

class FakeRawSocket {
  on() {
    return this;
  }
}

class FakeTcpSocket {
  public socket: { remoteAddress: string } | null = null;

  constructor(_host: string, _port: number) {}

  async connect() {
    this.socket = { remoteAddress: "93.184.216.34" };
  }

  async recv() {
    return await new Promise<null>(() => {});
  }

  async send(_data: Uint8Array) {}

  async close() {}

  pause() {}

  resume() {}
}

describe("Wisp stream instrumentation", () => {
  const connectionId = "wisp_stream_telemetry_test";
  const rawSocket = new FakeRawSocket();

  afterEach(() => {
    clearWispConnectionSocket(rawSocket);
    wispTelemetry.closeConnection(connectionId);
  });

  it("captures each multiplexed Wisp destination and its resolved remote address", async () => {
    installWispStreamInstrumentation();
    registerWispConnectionSocket(rawSocket, connectionId);
    wispTelemetry.registerConnection(connectionId, "203.0.113.8", null, { transport: "wisp" });

    const websocket = { _socket: rawSocket };
    const connection = new ((wisp as any).ServerConnection)(websocket, "/wisp/", { TCPSocket: FakeTcpSocket });
    connection.create_stream(1, 0x01, "1.1.1.1", 443);
    await new Promise(resolve => setTimeout(resolve, 20));

    expect(getWispStreamDestinations(rawSocket)).toEqual([
      expect.objectContaining({
        streamId: 1,
        protocol: "tcp",
        host: "1.1.1.1",
        port: 443,
        address: "93.184.216.34",
      }),
    ]);
    expect(wispTelemetry.getActiveStats("wisp").connections.find(connection => connection.connectionId === connectionId)).toMatchObject({
      destinationHost: "1.1.1.1",
      destinationAddress: "93.184.216.34",
      destinationPort: 443,
      activeStreams: 1,
    });

    await connection.close_stream(1);
    expect(wispTelemetry.getActiveStats("wisp").connections.find(connection => connection.connectionId === connectionId)?.activeStreams).toBe(0);
  });
});
