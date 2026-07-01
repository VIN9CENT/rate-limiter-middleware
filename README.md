# Rate Limiter Middleware

## What This Middleware Does

This middleware limits how often a caller can hit a protected route. It runs before your route handler, checks whether the caller still has requests remaining, and either lets the request through or rejects it with `429 Too Many Requests`.

It supports two algorithms; fixed window and token bucket — selectable per route, with two storage backends — in-memory and Redis. In-memory is for local development and single-instance use and Redis for production.

## Installation

```bash
npm install
```

Redis is required if you intend to use the Redis-backed store (recommended for production). The easiest way to run it locally is via the included `docker-compose.yml`:

```bash
docker compose up -d
```

Verify Redis is reachable:

```bash
docker exec -it $(docker compose ps -q redis) redis-cli ping
```

A healthy Redis instance responds with `PONG`.

Copy `.env.example` to `.env` and set `REDIS_URL` if your Redis instance isn't at the default `redis://localhost:6379`.

## Running Tests

```bash
npm test
```

This runs the full suite — unit tests, integration tests against a real Redis instance, and the concurrency simulations. Redis must be running (`docker compose up -d`) for the integration and concurrency tests to pass; the pure unit tests do not require it and will run even if Redis is down.

## Protecting a Route

```ts
import express from "express";
import { rateLimiter } from "./middleware/rateLimiter";

const app = express();

app.get(
  "/api/data",
  rateLimiter({ algorithm: "fixedWindow", limit: 10, windowSizeInSeconds: 60 }),
  (req, res) => {
    res.json({ message: "here is your data" });
  }
);
```

`rateLimiter(config)` returns Express middleware. Mount it in front of any route — it runs before the route handler and either calls `next()` or ends the request with a `429`.

## Configuring Limits Per Route

Every route configures its own algorithm, limits, and (optionally) its own storage backend and caller identification:

```ts
app.get(
  "/api/search",
  rateLimiter({
    algorithm: "tokenBucket",
    capacity: 20,
    refillRatePerSecond: 2,
    store: "redis",
  }),
  searchHandler
);

app.post(
  "/api/login",
  rateLimiter({
    algorithm: "fixedWindow",
    limit: 5,
    windowSizeInSeconds: 60,
    store: "redis",
    keyGenerator: (req) => req.body.email ?? req.ip,
  }),
  loginHandler
);
```

A route with no config at all is not supported and will fail immediately — see "Choosing an Algorithm" below for what happens when `algorithm` is missing.

By default, if `store` is omitted, each route gets its own in-memory store. Two routes never share a counter unless you deliberately pass the same store instance to both — this prevents one route's traffic from silently affecting another's limit.

## Choosing an Algorithm (Token Bucket vs Fixed Window)

**Fixed window** keeps one counter per caller per fixed time slice (e.g. every 60 seconds). Simple and predictable, but has a boundary burst problem: a caller can send their full limit right at the end of one window and again right at the start of the next, getting roughly double the limit in a short span around the boundary.

```ts
rateLimiter({ algorithm: "fixedWindow", limit: 100, windowSizeInSeconds: 60 })
```

**Token bucket** holds a capacity of tokens that refill continuously at a steady rate. A caller can burst up to the full capacity if they've been idle, but sustained traffic is capped at the refill rate over time. It does not suffer from the boundary burst problem, since there's no fixed reset point — the state refills continuously based on elapsed time (lazy refill), not a background timer.

```ts
rateLimiter({ algorithm: "tokenBucket", capacity: 20, refillRatePerSecond: 1 })
```

If `rateLimiter()` is called with no `algorithm` field (or no config object at all), it throws immediately, at route setup time — the server fails to boot rather than silently running unprotected. This is the documented default: there is no implicit fallback limit.

```
Error: rateLimiter() requires a config object with at least an 'algorithm' field set to 'fixedWindow' or 'tokenBucket'
```

## Caller Identification

By default, callers are identified by `req.ip`, falling back to the raw socket address if `req.ip` is unavailable. This is configurable via `keyGenerator`:

```ts
rateLimiter({
  algorithm: "fixedWindow",
  limit: 10,
  windowSizeInSeconds: 60,
  keyGenerator: (req) => req.headers["x-api-key"] as string,
})
```

**Trade-off worth knowing:** identifying by IP means a caller who switches networks (e.g. toggling a VPN) appears as a brand-new caller with a fresh allowance — their old usage doesn't follow them. Identifying by API key or authenticated user ID avoids this, at the cost of requiring the caller to be identifiable before the limiter runs.

## The Response Headers

An allowed request receives:

```
X-RateLimit-Remaining: 7
```

A rejected request receives:

```
HTTP/1.1 429 Too Many Requests
X-RateLimit-Remaining: 0
Retry-After: 23
```

```json
{
  "error": "Too Many Requests",
  "retryAfter": 23
}
```

`Retry-After` is computed differently per algorithm: for fixed window, it's the number of seconds until the current window ends. For token bucket, it's the number of seconds until at least one token will have refilled. `X-RateLimit-Remaining` is set on every response, allowed or rejected.

## In-Memory vs Redis (and the Distributed-State Limitation)

**In-memory storage only works correctly for exactly one running instance.** If your service runs as several instances behind a load balancer — the normal production setup — each instance keeps its own separate counters. A caller's requests get split across instances essentially at random, and each instance only ever sees and limits its own slice of that caller's traffic.

The practical effect: the caller's real effective limit multiplies roughly by the number of instances. A route configured with `limit: 10` behind 4 in-memory instances effectively allows up to 40 requests, because no single instance ever sees more than a quarter of the traffic and each one independently thinks the caller is under their limit. In-memory state is also lost entirely on restart or redeploy — a caller who was rate-limited a second before a deploy gets a completely fresh allowance immediately after.

Redis fixes this by moving the counters out of any single instance's memory and into one shared store every instance reads and writes. The limit becomes global again, because there's only one counter per caller, regardless of how many instances are running.

```ts
rateLimiter({ algorithm: "fixedWindow", limit: 100, windowSizeInSeconds: 60, store: "redis" })
```

The Redis connection is configured via `REDIS_URL` in `.env`, never hardcoded:

```bash
REDIS_URL=redis://localhost:6379
```

Both algorithms run correctly against Redis, using Lua scripts to keep the check-and-update atomic — see "Known Limitations" for why this matters.

## Running the Concurrency Tests

```bash
docker compose up -d
npm test
```

The concurrency simulations live in `src/tests/concurrency/`. Each fires 50 requests for a single caller simultaneously (via `Promise.all`) against a real Redis instance and asserts that the number actually admitted never exceeds the configured limit — for both fixed window and token bucket.

### Why atomicity matters

The core risk in a rate limiter is a race condition: two overlapping requests both read the same "current count," both independently decide there's room, and both get admitted — over-admitting past the configured limit. Redis's `INCR` command is atomic on its own, which is enough for fixed window. Token bucket is not — its decision involves reading a JSON-encoded state object, computing a refill, and writing it back, which is several steps rather than one command. That multi-step decision runs as a single atomic Lua script server-side, so no other request can interleave partway through.

This isn't only a Redis concern. The in-memory store had the same class of bug: an early version split its read and write across two separate `await`s, which let concurrent requests interleave inside a single Node process and both read stale state. It was found by writing a concurrency test against `MemoryStore` directly and watching it fail — 10 concurrent requests against a bucket of capacity 1 were all admitted. The fix was to make the in-memory read-compute-write happen as one uninterrupted synchronous block, the same principle as the Lua script, just without needing Lua since JavaScript's own single-threaded execution is enough once no `await` is allowed to split it.

## The Allowlist

Certain callers can bypass rate limiting entirely — useful for internal services, monitoring, or trusted partners.

```ts
import { addToAllowlist, removeFromAllowlist, isAllowlisted } from "./allowList/allowList";

addToAllowlist("192.168.1.50");
removeFromAllowlist("192.168.1.50");
isAllowlisted("192.168.1.50"); // false
```

The allowlist matches on whatever value your route's `keyGenerator` produces — so if a route identifies callers by API key, the allowlist should be populated with API keys, not IP addresses.

Changes take effect immediately, on the caller's next request — there is no restart required. The allowlist is not exposed over HTTP by this library; wiring it into your own admin interface, script, or internal route is left to the consuming application, since authenticating who is allowed to modify the allowlist is outside this library's scope.

An allowlisted caller's requests never touch the rate-limiting algorithm or the store — they're passed straight to `next()`.

## Known Limitations

- **In-memory storage does not survive multiple instances or restarts.** See "In-Memory vs Redis" above. It is intended for local development only.
- **The allowlist is process-local.** It is a plain in-memory `Set`, not backed by Redis. Across multiple instances, adding a caller to the allowlist on one instance does not propagate to the others. For a multi-instance deployment where the allowlist must be consistent everywhere, back it with Redis instead — not required by the current scope, but a straightforward extension of the existing `Store` pattern.
- **Token bucket's atomic Redis path and its in-memory fallback path are two separate implementations of the same math** — one in Lua, one in TypeScript. They're kept in sync manually. A change to the refill logic needs to be made in both places.
- **IP-based identification (the default) can be bypassed by switching networks.** A caller who changes IP mid-session appears as a new caller with a fresh allowance. Use `keyGenerator` with an API key or user ID for routes where this matters.
- **The `RedisStore.increment` and `RedisStore.checkTokenBucket` Redis commands are registered once, at first connection**, via `ioredis`'s `defineCommand`. If the Lua script files under `src/stores/lua/` are edited, the process must be restarted to pick up the change.