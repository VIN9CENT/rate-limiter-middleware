import { describe, it, expect, vi } from "vitest";
import { tokenBucket } from "../../algorithms/tokenBucket";
import { MemoryStore } from "../../stores/memoryStore";
import type { RateLimitConfig } from "../../algorithms/types";

describe("tokenBucket", () => {
  const config: RateLimitConfig = {
    algorithm: "tokenBucket",
    capacity: 3,
    refillRatePerSecond: 1,
  };

  it("allows a burst up to capacity", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const store = new MemoryStore();

    const r1 = await tokenBucket("caller-1", config, store);
    const r2 = await tokenBucket("caller-1", config, store);
    const r3 = await tokenBucket("caller-1", config, store);

    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(true);

    vi.useRealTimers();
  });

  it("rejects once the bucket is empty", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const store = new MemoryStore();

    await tokenBucket("caller-1", config, store);
    await tokenBucket("caller-1", config, store);
    await tokenBucket("caller-1", config, store);
    const r4 = await tokenBucket("caller-1", config, store);

    expect(r4.allowed).toBe(false);
    expect(r4.retryAfter).toBeGreaterThan(0);

    vi.useRealTimers();
  });

  it("refills a single token after waiting the refill interval", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const store = new MemoryStore();

    await tokenBucket("caller-1", config, store);
    await tokenBucket("caller-1", config, store);
    await tokenBucket("caller-1", config, store);
    const rejected = await tokenBucket("caller-1", config, store);
    expect(rejected.allowed).toBe(false);

    vi.setSystemTime(new Date("2026-01-01T00:00:01Z"));

    const r5 = await tokenBucket("caller-1", config, store);
    expect(r5.allowed).toBe(true);

    vi.useRealTimers();
  });

  it("cannot exceed the refill rate over time even when idle", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const store = new MemoryStore();

    await tokenBucket("caller-1", config, store);
    await tokenBucket("caller-1", config, store);
    await tokenBucket("caller-1", config, store);

    vi.setSystemTime(new Date("2026-01-01T00:00:10Z"));

    const allowedCalls: boolean[] = [];
    for (let i = 0; i < 5; i++) {
      const result = await tokenBucket("caller-1", config, store);
      allowedCalls.push(result.allowed);
    }

    const totalAllowed = allowedCalls.filter((a) => a).length;
    expect(totalAllowed).toBe(3);

    vi.useRealTimers();
  });

  it("gives retryAfter of 0 when allowed", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const store = new MemoryStore();

    const result = await tokenBucket("caller-1", config, store);
    expect(result.retryAfter).toBe(0);

    vi.useRealTimers();
  });
  it("does not over-admit under concurrent requests against MemoryStore", async () => {
  const store = new MemoryStore();
  const concurrentConfig: RateLimitConfig = {
    algorithm: "tokenBucket",
    capacity: 1,
    refillRatePerSecond: 1,
  };

  const results = await Promise.all(
    Array.from({ length: 10 }, () => tokenBucket("caller-1", concurrentConfig, store))
  );

  const allowedCount = results.filter((r) => r.allowed).length;
  expect(allowedCount).toBe(1);
});
});