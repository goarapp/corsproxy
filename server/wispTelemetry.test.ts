import { describe, expect, it } from "vitest";
import { wispTelemetry } from "./wispTelemetry";

describe("Wisp Multiplex & Connection Telemetry", () => {
  it("registers connections, tracks bytes, and calculates active statistics accurately", () => {
    const connId = "wisp_test_123";
    const stats = wispTelemetry.registerConnection(connId, "127.0.0.1", "Mozilla/5.0");

    expect(stats.connectionId).toBe(connId);
    expect(stats.status).toBe("connected");
    expect(stats.bytesReceived).toBe(0);

    wispTelemetry.recordBytes(connId, 500, 1200);
    const summary = wispTelemetry.getActiveStats();

    expect(summary.activeCount).toBeGreaterThanOrEqual(1);
    expect(summary.totalBytesReceived).toBeGreaterThanOrEqual(500);

    wispTelemetry.closeConnection(connId);
    const closedSummary = wispTelemetry.getActiveStats();
    expect(closedSummary.connections.find(c => c.connectionId === connId)?.status).toBe("closed");
  });
});
