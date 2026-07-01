import type { KeyGenerator } from "../identifiers/callerId";
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfter: number;
}

export interface RateLimitConfig {
  algorithm: "fixedWindow" | "tokenBucket";
  limit?: number;
  windowSizeInSeconds?: number;
  capacity?: number;
  refillRatePerSecond?: number;
  keyGenerator?: KeyGenerator;
  store?: "memory" | "redis";
}

export interface Algorithm {
  check(key: string, config: RateLimitConfig, store: Store): Promise<RateLimitResult>;
}

export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  increment(key: string, ttlSeconds: number): Promise<number>;
}