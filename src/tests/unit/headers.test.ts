import { describe, it, expect } from "vitest";
import request from "supertest";
import express from "express";
import { rateLimiter } from "../../middleware/rateLimiter";
import { MemoryStore } from "../../stores/memoryStore";

import { createTestApp } from "../helpers/createTestApp";

describe("rate limit headers", () => {
  it("sets X-RateLimit-Remaining on an allowed request", async () => {
    const app = createTestApp({ algorithm: "fixedWindow", limit: 2, windowSizeInSeconds: 60 });
    const res = await request(app).get("/test");

    expect(res.status).toBe(200);
    expect(res.headers["x-ratelimit-remaining"]).toBe("1");
  });

  it("does not send a 429 for allowed requests", async () => {
    const app = createTestApp({ algorithm: "fixedWindow", limit: 2, windowSizeInSeconds: 60 });
    const res = await request(app).get("/test");

    expect(res.status).not.toBe(429);
  });

  it("responds with 429 once the limit is exceeded", async () => {
    const app = createTestApp({ algorithm: "fixedWindow", limit: 2, windowSizeInSeconds: 60 });

    await request(app).get("/test");
    await request(app).get("/test");
    const res = await request(app).get("/test");

    expect(res.status).toBe(429);
  });

  it("includes Retry-After on a rejected request", async () => {
    const app = createTestApp({ algorithm: "fixedWindow", limit: 2, windowSizeInSeconds: 60 });

    await request(app).get("/test");
    await request(app).get("/test");
    const res = await request(app).get("/test");

    expect(res.headers["retry-after"]).toBeDefined();
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("sets X-RateLimit-Remaining to 0 on a rejected request", async () => {
    const app = createTestApp({ algorithm: "fixedWindow", limit: 2, windowSizeInSeconds: 60 });

    await request(app).get("/test");
    await request(app).get("/test");
    const res = await request(app).get("/test");

    expect(res.headers["x-ratelimit-remaining"]).toBe("0");
  });
});