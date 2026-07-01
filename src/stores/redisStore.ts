import type { Store } from "./types";
import { getRedisClient } from "../redisClient";

declare module "ioredis" {
  interface RedisCommander<Context> {
    fixedWindowIncr(key: string, ttlSeconds: number): Promise<number>;
    tokenBucketCheck(
      key: string,
      capacity: number,
      refillRatePerSecond: number,
      now: number,
      ttlSeconds: number
    ): Promise<[number, string, string]>;
  }
}

export class RedisStore implements Store {
  async get(key: string): Promise<string | null> {
    return await getRedisClient().get(key);
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await getRedisClient().set(key, value, "EX", ttlSeconds);
  }

  async increment(key: string, ttlSeconds: number): Promise<number> {
    return await getRedisClient().fixedWindowIncr(key, ttlSeconds);
  }

  async checkTokenBucket(
    key: string,
    capacity: number,
    refillRatePerSecond: number,
    ttlSeconds: number
  ): Promise<{ allowed: boolean; tokensAfter: number; refilled: number }> {
    const [allowed, tokensAfter, refilled] = await getRedisClient().tokenBucketCheck(
      key,
      capacity,
      refillRatePerSecond,
      Date.now(),
      ttlSeconds
    );
    return {
      allowed: allowed === 1,
      tokensAfter: Number(tokensAfter),
      refilled: Number(refilled),
    };
  }
}