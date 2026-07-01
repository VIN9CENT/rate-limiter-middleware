import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { tokenBucket } from "../../algorithms/tokenBucket";
import { RedisStore } from "../../stores/redisStore";
import { getRedisClient } from "../../redisClient";
import type { RateLimitConfig } from "../../algorithms/types";

describe("tokenBucket concurrency", () => {
  const store = new RedisStore();
  const testKey = "concurrency:tokenBucket:test";
  const config: RateLimitConfig = {
    algorithm: "tokenBucket",
    capacity: 5,
    refillRatePerSecond: 1,
  };

  beforeEach(async () => {
    await getRedisClient().del(testKey);
  });

  afterAll(async () => {
    await getRedisClient().del(testKey);
  });

  it("never admits more than capacity when 50 requests fire simultaneously", async () => {
    const results = await Promise.all(
      Array.from({ length: 50 }, () => tokenBucket(testKey, config, store))
    );

    const allowedCount = results.filter((r) => r.allowed).length;

    expect(allowedCount).toBe(5);
  });
});