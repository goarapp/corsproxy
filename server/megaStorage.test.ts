import { describe, expect, it } from "vitest";
import { megaStoragePut, megaStorageTest } from "./megaStorage";

describe("MEGA S3 Storage", () => {
  it("should connect to the MEGA S3 bucket", async () => {
    const result = await megaStorageTest();
    expect(result).toBe(true);
  });

  it("should upload a test file to MEGA S3", async () => {
    const testData = JSON.stringify({ test: true, timestamp: Date.now() });
    const result = await megaStoragePut(
      `test/connectivity-check-${Date.now()}.json`,
      testData,
      "application/json"
    );
    expect(result).not.toBeNull();
    expect(result?.key).toContain("test/connectivity-check");
    expect(result?.url).toContain("megabucket");
  });
});
