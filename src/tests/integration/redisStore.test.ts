import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { RedisStore } from "../../stores/redisStore";
import { getRedisClient } from "../../redisClient";
import {tokenBucket} from "../../algorithms/tokenBucket"
import type{RateLimitConfig} from "../../algorithms/types"

describe("RedisStore", () => {
  const store = new RedisStore();
  const testKey = "test:redisStore:counter";

  beforeEach(async () => {
    await getRedisClient().del(testKey);
  });

  afterAll(async () => {
    await getRedisClient().del(testKey);
    await getRedisClient().quit();
  });

  it("returns null for a key that does not exist", async () => {
    const value = await store.get(testKey);
    expect(value).toBeNull();
  });

  it("sets and retrieves a value", async () => {
    await store.set(testKey, "5", 60);
    const value = await store.get(testKey);
    expect(value).toBe("5");
  });

  it("increments a counter starting from 0", async () => {
    const result = await store.increment(testKey, 60);
    expect(result).toBe(1);
  });

  it("increments an existing counter", async () => {
    await store.increment(testKey, 60);
    const second = await store.increment(testKey, 60);
    expect(second).toBe(2);
  });

  it("sets an expiry on increment so the key does not persist forever", async () => {
    await store.increment(testKey, 60);
    const ttl = await getRedisClient().ttl(testKey);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60);
  });
  it("works with tokenBucket's JSON-encoded state", async () => {
  const config: RateLimitConfig = {
    algorithm: "tokenBucket",
    capacity: 2,
    refillRatePerSecond: 1,
  };
  const r1 = await tokenBucket(testKey, config, store);
  const r2 = await tokenBucket(testKey, config, store);
  const r3 = await tokenBucket(testKey, config, store);

  expect(r1.allowed).toBe(true);
  expect(r2.allowed).toBe(true);
  expect(r3.allowed).toBe(false);
});
});