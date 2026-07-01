import express, { type Express } from "express";
import { rateLimiter } from "../../middleware/rateLimiter";
import { MemoryStore } from "../../stores/memoryStore";
import type { RateLimitConfig, Store } from "../../algorithms/types";

export function createTestApp(config: RateLimitConfig, store: Store = new MemoryStore()): Express {
  const app = express();

  app.get("/test", rateLimiter(config, store), (_req, res) => {
    res.json({ ok: true });
  });

  return app;
}