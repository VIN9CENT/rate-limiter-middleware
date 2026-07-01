import { describe, it, expect } from "vitest";
import request from "supertest";
import { createTestApp } from "../helpers/createTestApp";
import { rateLimiter } from "../../middleware/rateLimiter";
import express from "express";
import { MemoryStore } from "../../stores/memoryStore";

describe("per-route configuration", () => {
  it("a route configured for fixedWindow uses fixed window behavior", async () => {
    const app = createTestApp({
      algorithm: "fixedWindow",
      limit: 2,
      windowSizeInSeconds: 60,
    });

    const r1 = await request(app).get("/test");
    const r2 = await request(app).get("/test");
    const r3 = await request(app).get("/test");

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
  });

  it("a route configured for tokenBucket uses token bucket behavior", async () => {
    const app = createTestApp({
      algorithm: "tokenBucket",
      capacity: 2,
      refillRatePerSecond: 1,
    });

    const r1 = await request(app).get("/test");
    const r2 = await request(app).get("/test");
    const r3 = await request(app).get("/test");

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
  });

 it("two routes with different algorithms run independently on the same app", async () => {
  const app = express();
  const fixedStore = new MemoryStore();
  const bucketStore = new MemoryStore();

  app.get(
    "/fixed",
    rateLimiter({ algorithm: "fixedWindow", limit: 1, windowSizeInSeconds: 60 }, fixedStore),
    (_req, res) => res.json({ ok: true })
  );

  app.get(
    "/bucket",
    rateLimiter({ algorithm: "tokenBucket", capacity: 1, refillRatePerSecond: 1 }, bucketStore),
    (_req, res) => res.json({ ok: true })
  );

  const fixedFirst = await request(app).get("/fixed");
  const fixedSecond = await request(app).get("/fixed");
  const bucketFirst = await request(app).get("/bucket");
  const bucketSecond = await request(app).get("/bucket");

  expect(fixedFirst.status).toBe(200);
  expect(fixedSecond.status).toBe(429);
  expect(bucketFirst.status).toBe(200);
  expect(bucketSecond.status).toBe(429);
});

it("two routes with different limits enforce their own limits independently", async () => {
  const app = express();
  const strictStore = new MemoryStore();
  const generousStore = new MemoryStore();

  app.get(
    "/strict",
    rateLimiter({ algorithm: "fixedWindow", limit: 1, windowSizeInSeconds: 60 }, strictStore),
    (_req, res) => res.json({ ok: true })
  );

  app.get(
    "/generous",
    rateLimiter({ algorithm: "fixedWindow", limit: 5, windowSizeInSeconds: 60 }, generousStore),
    (_req, res) => res.json({ ok: true })
  );

  const strictResults = await Promise.all([
    request(app).get("/strict"),
    request(app).get("/strict"),
  ]);

  const generousResults = await Promise.all(
    Array.from({ length: 5 }, () => request(app).get("/generous"))
  );

  expect(strictResults.filter((r) => r.status === 200).length).toBe(1);
  expect(generousResults.every((r) => r.status === 200)).toBe(true);
});

  it("throws immediately when no algorithm is specified", () => {
    expect(() => {
      rateLimiter({} as never);
    }).toThrow();
  });

  it("throws immediately when config is undefined", () => {
    expect(() => {
      rateLimiter(undefined as never);
    }).toThrow();
  });
  it("two default-configured routes do not share a counter for the same caller", async () => {
  const app = express();

  app.get(
    "/route-a",
    rateLimiter({ algorithm: "fixedWindow", limit: 1, windowSizeInSeconds: 60 }),
    (_req, res) => res.json({ ok: true })
  );

  app.get(
    "/route-b",
    rateLimiter({ algorithm: "fixedWindow", limit: 1, windowSizeInSeconds: 60 }),
    (_req, res) => res.json({ ok: true })
  );

  const routeA = await request(app).get("/route-a");
  const routeB = await request(app).get("/route-b");

  expect(routeA.status).toBe(200);
  expect(routeB.status).toBe(200);
});
});