import type { RateLimitConfig, RateLimitResult, Store } from "./types";

interface BucketState {
  tokens: number;
  lastRefillTimestamp: number;
}

interface AtomicTokenBucketStore {
  checkTokenBucket(
    key: string,
    capacity: number,
    refillRatePerSecond: number,
    ttlSeconds: number
  ): Promise<{ allowed: boolean; tokensAfter: number; refilled: number }>;
}

function supportsAtomicTokenBucket(
  store: Store
): store is Store & AtomicTokenBucketStore {
  return typeof (store as unknown as AtomicTokenBucketStore).checkTokenBucket === "function";
}

export async function tokenBucket(
  key: string,
  config: RateLimitConfig,
  store: Store
): Promise<RateLimitResult> {
  const { capacity, refillRatePerSecond } = config;
  if (capacity === undefined || refillRatePerSecond === undefined) {
    throw new Error("tokenBucket requires capacity and refillRatePerSecond in config");
  }

  const ttlSeconds = 3600;

  if (supportsAtomicTokenBucket(store)) {
    const { allowed, tokensAfter, refilled } = await store.checkTokenBucket(
      key,
      capacity,
      refillRatePerSecond,
      ttlSeconds
    );

    const remaining = Math.floor(tokensAfter);
    const retryAfter = allowed
      ? 0
      : Math.ceil((1 - refilled) / refillRatePerSecond);

    return { allowed, remaining, retryAfter };
  }

  // Non-atomic fallback — safe for MemoryStore since JS is single-threaded
  // per request, but NOT safe for a hypothetical future non-atomic Store.
  const now = Date.now();
  const raw = await store.get(key);

  const state: BucketState = raw
    ? (JSON.parse(raw) as BucketState)
    : { tokens: capacity, lastRefillTimestamp: now };

  const elapsedSeconds = (now - state.lastRefillTimestamp) / 1000;
  const tokensToAdd = elapsedSeconds * refillRatePerSecond;
  const refilledTokens = Math.min(capacity, state.tokens + tokensToAdd);

  const allowed = refilledTokens >= 1;
  const tokensAfter = allowed ? refilledTokens - 1 : refilledTokens;

  await store.set(
    key,
    JSON.stringify({ tokens: tokensAfter, lastRefillTimestamp: now }),
    ttlSeconds
  );

  const remaining = Math.floor(tokensAfter);
  const retryAfter = allowed
    ? 0
    : Math.ceil((1 - refilledTokens) / refillRatePerSecond);

  return { allowed, remaining, retryAfter };
}