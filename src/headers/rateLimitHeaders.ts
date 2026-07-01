import type { Response } from "express";
import type { RateLimitResult } from "../algorithms/types";

export function setRateLimitHeaders(res: Response, result: RateLimitResult): void {
  res.setHeader("X-RateLimit-Remaining", result.remaining);

  if (!result.allowed) {
    res.setHeader("Retry-After", result.retryAfter);
  }
}

export function sendRateLimitExceeded(res: Response, result: RateLimitResult): void {
  res.status(429).json({
    error: "Too Many Requests",
    retryAfter: result.retryAfter,
  });
}