import Redis from "ioredis";
import { readFileSync } from "fs";
import { join } from "path";
import { env } from "./config/env";

let client: Redis | undefined;

export function getRedisClient(): Redis {
  if (!client) {
    client = new Redis(env.REDIS_URL);

    client.on("error", (err) => {
      console.error("Redis connection error:", err);
    });

    client.on("connect", () => {
      console.log("Connected to Redis at", env.REDIS_URL);
    });

    const luaDir = join(import.meta.dirname, "stores", "lua");

    client.defineCommand("fixedWindowIncr", {
      numberOfKeys: 1,
      lua: readFileSync(join(luaDir, "fixedWindow.lua"), "utf-8"),
    });

    client.defineCommand("tokenBucketCheck", {
      numberOfKeys: 1,
      lua: readFileSync(join(luaDir, "tokenBucket.lua"), "utf-8"),
    });
  }

  return client;
}