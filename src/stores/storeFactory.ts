import type { Store } from "./types";
import { MemoryStore } from "./memoryStore";
import { RedisStore } from "./redisStore";

let redisStore: RedisStore | undefined;

export function createStore(backend: "memory" | "redis" = "memory"): Store {
  if (backend === "redis") {
    if (!redisStore) {
      redisStore = new RedisStore();
    }
    return redisStore;
  }
  return new MemoryStore();
}