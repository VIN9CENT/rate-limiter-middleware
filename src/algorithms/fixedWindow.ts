import type { RateLimitConfig, RateLimitResult, Store } from "./types";

export async function fixedWindow(
  key: string,
  config: RateLimitConfig,
  store: Store
): Promise<RateLimitResult> {
  const { limit, windowSizeInSeconds } = config;
  if (limit === undefined || windowSizeInSeconds === undefined) {
    throw new Error("fixedWindow requires limit and windowSizeInSeconds in config");
  }

  const nowInSeconds = Math.floor(Date.now() / 1000);
  const windowId = Math.floor(nowInSeconds / windowSizeInSeconds);
  const windowStartTime = windowId * windowSizeInSeconds;
  const windowKey = `${key}:${windowId}`;

  const count = await store.increment(windowKey, windowSizeInSeconds);

  const remaining = Math.max(0, limit - count);
  const allowed = count <= limit;
  const retryAfter = allowed ? 0 : windowStartTime + windowSizeInSeconds - nowInSeconds;

  return { allowed, remaining, retryAfter };
}