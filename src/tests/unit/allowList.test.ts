import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { createTestApp } from "../helpers/createTestApp";
import {
  addToAllowlist,
  removeFromAllowlist,
  isAllowlisted,
} from "../../allowList/allowList";

describe("allowlist", () => {
  const testCallerKey = "allowlist-test-caller";

  const config = {
    algorithm: "fixedWindow" as const,
    limit: 1,
    windowSizeInSeconds: 60,
    keyGenerator: () => testCallerKey,
  };

  beforeEach(() => {
    removeFromAllowlist(testCallerKey);
  });

  it("isAllowlisted returns false for a caller not on the list", () => {
    expect(isAllowlisted(testCallerKey)).toBe(false);
  });

  it("isAllowlisted returns true after addToAllowlist is called", () => {
    addToAllowlist(testCallerKey);
    expect(isAllowlisted(testCallerKey)).toBe(true);
  });

  it("an allowlisted caller bypasses the limit entirely", async () => {
    addToAllowlist(testCallerKey);
    const app = createTestApp(config);

    const r1 = await request(app).get("/test");
    const r2 = await request(app).get("/test");
    const r3 = await request(app).get("/test");

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
  });

  it("a non-allowlisted caller is still limited normally", async () => {
    const app = createTestApp(config);

    const r1 = await request(app).get("/test");
    const r2 = await request(app).get("/test");

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(429);
  });

  it("removing a caller re-applies normal limits on their next request", async () => {
    addToAllowlist(testCallerKey);
    const app = createTestApp(config);

    const r1 = await request(app).get("/test");
    expect(r1.status).toBe(200);

    removeFromAllowlist(testCallerKey);

    const r2 = await request(app).get("/test");
    const r3 = await request(app).get("/test");

    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
  });
});