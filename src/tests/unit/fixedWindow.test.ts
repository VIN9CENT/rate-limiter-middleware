import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { fixedWindow } from "../../algorithms/fixedWindow";
import { MemoryStore } from "../../stores/memoryStore";
import type { RateLimitConfig } from "../../algorithms/types";

describe("fixedWindow", () => {
  let store: MemoryStore;
  const config: RateLimitConfig = {
    limit: 3,
    windowSizeInSeconds: 60,
    algorithm: "fixedWindow",
  };

  beforeEach(() => {
    store = new MemoryStore();
  });

  it("allows requests up to the limit", async () => {
    const r1 = await fixedWindow("caller-1", config, store);
    const r2 = await fixedWindow("caller-1", config, store);
    const r3 = await fixedWindow("caller-1", config, store);

    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(true);
    expect(r3.remaining).toBe(0);
  });

  it("rejects the request that exceeds the limit", async () => {
    await fixedWindow("caller-1", config, store);
    await fixedWindow("caller-1", config, store);
    await fixedWindow("caller-1", config, store);
    const r4 = await fixedWindow("caller-1", config, store);

    expect(r4.allowed).toBe(false);
    expect(r4.remaining).toBe(0);
    expect(r4.retryAfter).toBeGreaterThan(0);
  });

  it("tracks different callers separately", async () => {
    await fixedWindow("caller-1", config, store);
    await fixedWindow("caller-1", config, store);
    await fixedWindow("caller-1", config, store);

    const callerTwoResult = await fixedWindow("caller-2", config, store);

    expect(callerTwoResult.allowed).toBe(true);
    expect(callerTwoResult.remaining).toBe(2);
  });

  it("gives retryAfter of 0 when allowed", async () => {
    const result = await fixedWindow("caller-1", config, store);
    expect(result.retryAfter).toBe(0);
  });
  it("resets the allowance when the window ends", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));

    await fixedWindow("caller-1", config, store);
    await fixedWindow("caller-1", config, store);
    const r3 = await fixedWindow("caller-1", config, store);
    expect(r3.allowed).toBe(true);
    expect(r3.remaining).toBe(0);

    const r4 = await fixedWindow("caller-1", config, store);
    expect(r4.allowed).toBe(false);

  
    vi.setSystemTime(new Date("2026-01-01T00:01:01Z"));

    const r5 = await fixedWindow("caller-1", config, store);
    expect(r5.allowed).toBe(true);
    expect(r5.remaining).toBe(2);

    vi.useRealTimers();
  });
  it("does not over-admit under concurrent requests against MemoryStore", async () => {
  const concurrentStore = new MemoryStore();
  const strictConfig: RateLimitConfig = {
    algorithm: "fixedWindow",
    limit: 1,
    windowSizeInSeconds: 60,
  };

  const results = await Promise.all(
    Array.from({ length: 10 }, () => fixedWindow("caller-1", strictConfig, concurrentStore))
  );

  const allowedCount = results.filter((r) => r.allowed).length;
  expect(allowedCount).toBe(1);
});
});
