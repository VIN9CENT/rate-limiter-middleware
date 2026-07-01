import type { Store } from "./types";

interface Entry {
  value: string;
  expiresAt: number;
}

interface BucketState {
  tokens: number;
  lastRefillTimestamp: number;
}

export class MemoryStore implements Store {
  private store = new Map<string, Entry>();

  async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  increment(key: string, ttlSeconds: number): Promise<number> {
    const entry = this.store.get(key);
    const now = Date.now();

    const isExpired = entry !== undefined && now > entry.expiresAt;
    const currentValue = entry === undefined || isExpired ? 0 : Number(entry.value);
    const newValue = currentValue + 1;

    this.store.set(key, {
      value: String(newValue),
      expiresAt: now + ttlSeconds * 1000,
    });

    return Promise.resolve(newValue);
  }

  checkTokenBucket(
    key: string,
    capacity: number,
    refillRatePerSecond: number,
    ttlSeconds: number
  ): Promise<{ allowed: boolean; tokensAfter: number; refilled: number }> {
    const entry = this.store.get(key);
    const now = Date.now();

    const isExpired = entry !== undefined && now > entry.expiresAt;
    const state: BucketState =
      entry === undefined || isExpired
        ? { tokens: capacity, lastRefillTimestamp: now }
        : (JSON.parse(entry.value) as BucketState);

    const elapsedSeconds = (now - state.lastRefillTimestamp) / 1000;
    const refilled = Math.min(capacity, state.tokens + elapsedSeconds * refillRatePerSecond);

    const allowed = refilled >= 1;
    const tokensAfter = allowed ? refilled - 1 : refilled;

    this.store.set(key, {
      value: JSON.stringify({ tokens: tokensAfter, lastRefillTimestamp: now }),
      expiresAt: now + ttlSeconds * 1000,
    });

    return Promise.resolve({ allowed, tokensAfter, refilled });
  }
}