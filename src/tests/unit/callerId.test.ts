import { describe, it, expect } from "vitest";
import request from "supertest";
import express from "express";
import { rateLimiter } from "../../middleware/rateLimiter";
import { MemoryStore } from "../../stores/memoryStore";

describe("caller identification", () => {
  it("uses a custom keyGenerator when provided", async () => {
    const store = new MemoryStore();
    const app = express();

    app.get(
      "/custom-key",
      rateLimiter(
        {
          algorithm: "fixedWindow",
          limit: 1,
          windowSizeInSeconds: 60,
          keyGenerator: () => "same-key-always",
        },
        store
      ),
      (_req, res) => res.json({ ok: true })
    );

    const r1 = await request(app).get("/custom-key");
    const r2 = await request(app).get("/custom-key");

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(429);
  });
});