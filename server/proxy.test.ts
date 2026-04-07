import { describe, it, expect, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import type { Request, Response } from "express";

// Mock the apiKeyDb module
vi.mock("./apiKeyDb", () => {
  let keyCounter = 0;
  const keys: Record<string, any> = {};

  return {
    generateApiKey: vi.fn(async (label?: string) => {
      keyCounter++;
      const key = `cpx_test_${keyCounter}`;
      const record = {
        id: keyCounter,
        key,
        label: label || null,
        requestCount: 0,
        active: 1,
        createdAt: new Date(),
        lastUsedAt: null,
      };
      keys[key] = record;
      return record;
    }),
    getApiKeyByKey: vi.fn(async (key: string) => {
      return keys[key] || null;
    }),
    incrementRequestCount: vi.fn(async () => {}),
  };
});

function createMockContext(overrides?: Partial<TrpcContext>): TrpcContext {
  return {
    req: {} as Request,
    res: {
      clearCookie: vi.fn(),
      cookie: vi.fn(),
    } as unknown as Response,
    user: null,
    ...overrides,
  };
}

describe("API Key Generation", () => {
  it("should generate an API key without a label", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.apiKey.generate({ label: undefined });

    expect(result).toBeDefined();
    expect(result.key).toMatch(/^cpx_/);
    expect(result.label).toBeNull();
    expect(result.requestCount).toBe(0);
    expect(result.active).toBe(1);
  });

  it("should generate an API key with a label", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.apiKey.generate({ label: "My Test Key" });

    expect(result).toBeDefined();
    expect(result.key).toMatch(/^cpx_/);
    expect(result.label).toBe("My Test Key");
  });

  it("should return key info for a valid key", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);

    // Generate a key first
    const generated = await caller.apiKey.generate({ label: "Info Test" });

    // Look it up
    const info = await caller.apiKey.info({ key: generated.key });

    expect(info).toBeDefined();
    expect(info!.key).toBe(generated.key);
    expect(info!.active).toBe(true);
    expect(info!.requestCount).toBe(0);
  });

  it("should return null for an invalid key", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);

    const info = await caller.apiKey.info({ key: "cpx_nonexistent" });

    expect(info).toBeNull();
  });
});
