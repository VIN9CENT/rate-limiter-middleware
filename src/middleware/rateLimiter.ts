import type { Request, Response, NextFunction } from "express";
import type { RateLimitConfig, Store } from "../algorithms/types";
import { fixedWindow } from "../algorithms/fixedWindow";

import { tokenBucket } from "../algorithms/tokenBucket";
import { defaultKeyGenerator } from "../identifiers/callerId";
import { isAllowlisted } from "../allowList/allowList";
import { setRateLimitHeaders, sendRateLimitExceeded } from "../headers/rateLimitHeaders";
import { createStore } from "../stores/storeFactory";


export function rateLimiter(config: RateLimitConfig, explicitStore?: Store) {
  if (!config || !config.algorithm) {
    throw new Error(
      "rateLimiter() requires a config object with at least an 'algorithm' field set to 'fixedWindow' or 'tokenBucket'",
    );
  }

  const store = explicitStore ?? createStore(config.store);

return async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const key = (config.keyGenerator ?? defaultKeyGenerator)(req);

  if (isAllowlisted(key)) {
    next();
    return;
  }

  try {
    const result =
      config.algorithm === "fixedWindow"
        ? await fixedWindow(key, config, store)
        : await tokenBucket(key, config, store);

    setRateLimitHeaders(res, result);

    if (!result.allowed) {
      sendRateLimitExceeded(res, result);
      return;
    }

    next();
  } catch (err) {
    console.error("Rate limiter store failure, failing open:", err);
    next();
  }
};
}