import express from "express";
import { rateLimiter } from "./middleware/rateLimiter";
import { RedisStore } from "./stores/redisStore";

export function createApp() {
  const app = express();

  app.use(express.json());

  app.get("/ping", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get(
    "/limited",
    rateLimiter({
      limit: 3,
      windowSizeInSeconds: 60,
      algorithm: "fixedWindow",
    }),
    (_req, res) => {
      res.json({ message: "request allowed" });
    },
  );
  app.get(
    "/limited-bucket",
    rateLimiter({
      algorithm: "tokenBucket",
      capacity: 3,
      refillRatePerSecond: 1,
    }),
    (_req, res) => {
      res.json({ message: "request allowed" });
    },
  );
  app.get(
  "/limited-redis",
  rateLimiter(
    { algorithm: "fixedWindow", limit: 3, windowSizeInSeconds: 60 },
    new RedisStore()
  ),
  (_req, res) => {
    res.json({ message: "request allowed" });
  }
);
app.get(
  "/limited-bucket-redis",
  rateLimiter(
    { algorithm: "tokenBucket", capacity: 3, refillRatePerSecond: 1 },
    new RedisStore()
  ),
  (_req, res) => res.json({ message: "request allowed" })
);
  

  return app;
}
