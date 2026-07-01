import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { fixedWindow } from "../../algorithms/fixedWindow";
import { RedisStore } from "../../stores/redisStore";
import { getRedisClient } from "../../redisClient";
import type { RateLimitConfig } from "../../algorithms/types";

describe("fixedWindow concurrency", () => {
  const store = new RedisStore();
  const testKey = "concurrency:fixedWindow:test";
  const config: RateLimitConfig = {
    algorithm: "fixedWindow",
    limit: 5,
    windowSizeInSeconds: 60,
  };

  beforeEach(async () => {
    await getRedisClient().del(testKey);
  });

  afterAll(async () => {
    await getRedisClient().del(testKey);
  });

  it("never admits more than the limit when 50 requests fire simultaneously", async () => {
    const results = await Promise.all(
      Array.from({ length: 50 }, () => fixedWindow(testKey, config, store))
    );

    const allowedCount = results.filter((r) => r.allowed).length;

    expect(allowedCount).toBe(5);
  });
});