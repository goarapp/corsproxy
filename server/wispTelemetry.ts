// WebSocket import not required for telemetry metadata tracking

export interface WispConnectionStats {
  connectionId: string;
  clientIp: string | null;
  userAgent: string | null;
  connectedAt: string;
  bytesReceived: number;
  bytesSent: number;
  activeStreams: number;
  status: "connected" | "closed";
}

class WispTelemetryManager {
  private connections = new Map<string, WispConnectionStats>();

  public registerConnection(connectionId: string, clientIp: string | null, userAgent: string | null): WispConnectionStats {
    const stats: WispConnectionStats = {
      connectionId,
      clientIp,
      userAgent,
      connectedAt: new Date().toISOString(),
      bytesReceived: 0,
      bytesSent: 0,
      activeStreams: 1,
      status: "connected",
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

  public closeConnection(connectionId: string): void {
    const stats = this.connections.get(connectionId);
    if (stats) {
      stats.status = "closed";
      stats.activeStreams = 0;
    }
    // Keep in memory briefly or clean up
    setTimeout(() => {
      this.connections.delete(connectionId);
    }, 60 * 1000);
  }

  public getActiveStats(): { activeCount: number; totalBytesReceived: number; totalBytesSent: number; connections: WispConnectionStats[] } {
    let activeCount = 0;
    let totalBytesReceived = 0;
    let totalBytesSent = 0;
    const conns: WispConnectionStats[] = [];

    for (const stats of Array.from(this.connections.values())) {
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
