// WebSocket import not required for telemetry metadata tracking

export interface WispConnectionStats {
  connectionId: string;
  transport: "wisp" | "tcp";
  clientIp: string | null;
  userAgent: string | null;
  apiKeyId: number | null;
  destinationHost: string | null;
  destinationAddress: string | null;
  destinationPort: number | null;
  connectedAt: string;
  closedAt: string | null;
  bytesReceived: number;
  bytesSent: number;
  activeStreams: number;
  status: "connected" | "closed" | "error" | "rejected";
  errorMessage: string | null;
}

export interface WispStreamTelemetry {
  streamId: number;
  protocol: "tcp" | "udp";
  host: string;
  port: number;
  address: string | null;
}

class WispTelemetryManager {
  private connections = new Map<string, WispConnectionStats>();

  public registerConnection(
    connectionId: string,
    clientIp: string | null,
    userAgent: string | null,
    options: Partial<Pick<WispConnectionStats, "transport" | "apiKeyId" | "destinationHost" | "destinationAddress" | "destinationPort">> = {},
  ): WispConnectionStats {
    const stats: WispConnectionStats = {
      connectionId,
      transport: options.transport ?? "wisp",
      clientIp,
      userAgent,
      apiKeyId: options.apiKeyId ?? null,
      destinationHost: options.destinationHost ?? null,
      destinationAddress: options.destinationAddress ?? null,
      destinationPort: options.destinationPort ?? null,
      connectedAt: new Date().toISOString(),
      closedAt: null,
      bytesReceived: 0,
      bytesSent: 0,
      activeStreams: options.transport === "wisp" ? 0 : 1,
      status: "connected",
      errorMessage: null,
    };
    this.connections.set(connectionId, stats);
    return stats;
  }

  public recordBytes(connectionId: string, received: number, sent: number): void {
    const stats = this.connections.get(connectionId);
    if (stats) {
      stats.bytesReceived += received;
      stats.bytesSent += sent;
    }
  }

  public setDestination(connectionId: string, host: string, address: string | null, port: number): void {
    const stats = this.connections.get(connectionId);
    if (!stats) return;
    stats.destinationHost = host;
    stats.destinationAddress = address;
    stats.destinationPort = port;
  }

  public registerWispStream(connectionId: string, stream: WispStreamTelemetry): void {
    const stats = this.connections.get(connectionId);
    if (!stats) return;
    stats.activeStreams += 1;
    if (!stats.destinationHost) {
      stats.destinationHost = stream.host;
      stats.destinationAddress = stream.address;
      stats.destinationPort = stream.port;
    }
  }

  public updateWispStreamAddress(connectionId: string, streamId: number, address: string): void {
    const stats = this.connections.get(connectionId);
    if (!stats || stats.destinationAddress || streamId < 0) return;
    stats.destinationAddress = address;
  }

  public closeWispStream(connectionId: string, _streamId: number): void {
    const stats = this.connections.get(connectionId);
    if (stats) {
      stats.activeStreams = Math.max(0, stats.activeStreams - 1);
    }
  }

  public closeConnection(connectionId: string, status: "closed" | "error" | "rejected" = "closed", errorMessage: string | null = null): void {
    const stats = this.connections.get(connectionId);
    if (stats) {
      stats.status = status;
      stats.activeStreams = 0;
      stats.closedAt = new Date().toISOString();
      stats.errorMessage = errorMessage;
    }
    // Keep in memory briefly or clean up
    setTimeout(() => {
      this.connections.delete(connectionId);
    }, 60 * 1000);
  }

  public getActiveStats(transport?: "wisp" | "tcp"): { activeCount: number; totalBytesReceived: number; totalBytesSent: number; connections: WispConnectionStats[] } {
    let activeCount = 0;
    let totalBytesReceived = 0;
    let totalBytesSent = 0;
    const conns: WispConnectionStats[] = [];

    for (const stats of Array.from(this.connections.values())) {
      if (transport && stats.transport !== transport) continue;
      conns.push(stats);
      if (stats.status === "connected") {
        activeCount++;
      }
      totalBytesReceived += stats.bytesReceived;
      totalBytesSent += stats.bytesSent;
    }

    return {
      activeCount,
      totalBytesReceived,
      totalBytesSent,
      connections: conns.sort((a, b) => new Date(b.connectedAt).getTime() - new Date(a.connectedAt).getTime()),
    };
  }
}

export const wispTelemetry = new WispTelemetryManager();
