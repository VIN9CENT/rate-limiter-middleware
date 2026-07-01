# Sprint 3: Rate Limiter Middleware

**Duration:** 2 days
**Format:** Solo · timed · mandatory peer review · one mid-sprint requirement injection
**Trains:** Token bucket / fixed window algorithms, Redis, distributed state, HTTP headers, library design

You have joined a software team whose APIs keep getting overwhelmed. One client's runaway script can hammer an endpoint thousands of times a minute and degrade the service for everyone else; scrapers and brute-force attempts go unchecked; there is no consistent way to say "this caller has had enough for now." Each service tries to solve it differently, or not at all.

Your task is to build reusable rate-limiting middleware that caps how often any single caller can hit a route, rejects callers who exceed their allowance with the correct signals, and — crucially — keeps working correctly in production, where the service runs as several instances and handles many requests at the same instant.

This sprint puts your back-end middleware and HTTP skills to work and reaches for the atomicity ideas behind transactions, applied here through a shared store rather than a database. It introduces one new operational idea as a mid-sprint requirement injection: letting trusted callers bypass the limits without taking the service down to reconfigure it.

## Technical Constraints

Students must follow these constraints:

- Do not use an external rate-limiting library for the core logic. Your framework's middleware mechanism and a Redis client are expected.
- Do not implement only one algorithm. Both token bucket and fixed window counter are required.
- Do not hardcode the limits or the algorithm. They must be configurable per route.
- Do not treat in-memory storage as the production answer. The production option must use a shared store (Redis).
- Do not perform the check-and-update non-atomically. Concurrent requests must never admit more than the configured limit.
- Do not omit or miscompute the rate-limit headers (429, Retry-After, X-RateLimit-Remaining).
- Do not put the limiting logic inside route handlers. It must run as middleware, before the handler.
- Do not skip the concurrency simulation tests.
- Do not skip documentation, and do not omit an explicit explanation of the distributed-state limitation.

## Functional Requirements

The requirements are grouped into six phases. Build and test each phase before moving to the next — the phases are ordered so that you always have a working limiter in your hands, and the hardest parts (the shared store and concurrency safety) come last. (The seventh concept, the allowlist, arrives as a requirement injection partway through the sprint; see Extended Requirements.)

### Phase 1 — Middleware and the fixed window algorithm (in memory)

#### REQ-001: Build the rate-limiting middleware

Build middleware that runs on every request to a protected route, before the route handler. It inspects the request and either lets it proceed or stops it with a rejection.

**Acceptance criteria:**
- The middleware runs before the route handler on each request to a protected route.
- It can allow a request to proceed to the handler.
- It can stop a request and respond without the handler ever running.
- It is reusable across multiple routes, not rewritten per route.
- The limiting logic is separated from the route handlers.

#### REQ-002: Identify the caller

A rate limit is always applied per caller. The value used to identify a caller — IP address, API key, user id — must be configurable, and each caller's usage is tracked separately under its own key.

**Acceptance criteria:**
- Each caller's usage is tracked separately under its own key.
- The value used to identify a caller is configurable (e.g. IP address, API key, user id).
- Two different callers do not share an allowance.
- The default identification key is documented.

#### REQ-003: Implement the fixed window counter (in memory)

Keep one counter per caller per fixed time window. Each request increments it; once it exceeds the limit, further requests in that window are rejected; when the window ends, the allowance resets. Store the counters in memory for now.

**Acceptance criteria:**
- Within a window, requests up to the limit are allowed.
- The request that exceeds the limit is rejected.
- When the window ends, the allowance resets.
- The limit and the window size are configurable.
- Counts are kept per caller.

### Phase 2 — The HTTP contract

#### REQ-004: Reject with 429 and the correct headers

A rejected request must speak the standard rate-limiting HTTP vocabulary, because clients depend on it.

**Acceptance criteria:**
- A rejected request responds with HTTP 429 Too Many Requests.
- The response includes a Retry-After value telling the client when it may try again.
- The response includes X-RateLimit-Remaining showing how many requests remain in the current allowance.
- These values are computed correctly for the algorithm in use (e.g. Retry-After reflects window reset for fixed window and token refill for token bucket).
- Allowed requests are not given a 429.

### Phase 3 — The second algorithm and per-route configuration

#### REQ-005: Implement the token bucket (in memory)

A bucket holds up to a configured capacity of tokens and is refilled at a steady rate. Each request must take one token; if the bucket is empty, the request is rejected. Tokens accumulate up to the cap while a caller is idle, allowing a controlled burst, but over time a caller cannot exceed the refill rate. Compute the refill from elapsed time on each request (lazy refill) rather than running a background timer. Store the buckets in memory for now.

**Acceptance criteria:**
- A caller with a token available is allowed, and one token is consumed.
- A caller whose bucket is empty is rejected.
- Tokens refill over time up to the configured capacity.
- A caller that has been idle can make a burst up to the capacity.
- Over time, a caller cannot exceed the configured refill rate.
- The capacity and the refill rate are configurable.

#### REQ-006: Configure the limit and algorithm per route

Each route can choose which algorithm to apply and what limits to use.

**Acceptance criteria:**
- A route can be configured to use either fixed window or token bucket.
- A route can be configured with its own limit values.
- Different routes can run different algorithms and limits at the same time.
- An unconfigured route behaves in a documented default way.
- Configuration does not require editing the middleware's internal code.

### Phase 4 — Distributed state and Redis

#### REQ-007: Document the distributed-state limitation

In-memory storage is correct for exactly one instance. In production the service runs as several instances behind a load balancer, each with its own counters, so a caller's requests are split across instances that each count only their slice — and the effective limit multiplies. You must identify and explain this explicitly.

**Acceptance criteria:**
- The README explains why in-memory storage fails when more than one instance of the service runs.
- The explanation states the effect on the effective limit — that it multiplies roughly with the number of instances.
- The README notes that in-memory state is also lost on restart or deploy.
- The explanation makes clear why a shared store is required for production.

#### REQ-008: Provide a Redis-backed store (production option)

Move the limiter's state into Redis so that every instance reads and writes the same counters and the limit becomes global again. This is the production option; the storage backend is selectable via configuration.

**Acceptance criteria:**
- Both algorithms can run against a Redis-backed store.
- With the Redis-backed store, separate instances share the same counts for a given caller.
- The storage backend (in-memory or Redis) is selectable via configuration.
- The Redis connection is configurable, not hardcoded.
- The README documents how to run the middleware against Redis.

### Phase 5 — Concurrency

#### REQ-009: Make counting correct under concurrency

The per-request decision is a read-modify-write: read the current count or tokens, check it against the limit, update, write back. If two overlapping requests interleave, both can read the same value, both decide there is room, and both are admitted — a race condition whose symptom for a rate limiter is over-admission. The check-and-update must execute as a single atomic operation, even when the decision involves several steps.

**Acceptance criteria:**
- Under many concurrent requests from one caller, the limiter never admits more than the configured limit.
- The check-and-update for a request is performed atomically.
- The atomic guarantee holds for both algorithms, including when the decision involves several steps rather than a single store command.
- The outcome is the same whether requests arrive one after another or all at once.
- This is demonstrated by the concurrency simulation tests (REQ-010).

### Phase 6 — Tests and documentation

#### REQ-010: Concurrency simulation and edge-case tests

Prove the limiter holds under overlapping load, and cover each behaviour with edge cases.

**Acceptance criteria:**
- A concurrency simulation fires many overlapping requests for one caller and asserts the limit is never exceeded.
- The concurrency simulation covers both algorithms.
- Each behaviour (fixed window, token bucket, the headers, per-route configuration, the Redis-backed store) has at least 5 edge-case tests.
- Tests include both allowed and rejected cases.
- Tests run from a documented command.

#### REQ-011: Provide a README.md

Create a README.md written for another developer, not for the instructor.

**Acceptance criteria:**
- The README explains what the middleware does.
- The README shows how to protect a route and configure its limit and algorithm.
- The README documents the response headers.
- The README explains the in-memory and Redis options and the distributed-state limitation.
- The README shows how to run the tests, including the concurrency simulation.
- The README includes at least 3 usage examples.

## Extended Requirements (Day-1 Requirement Injection)

On the announced day mid-sprint, the following is introduced. You adapt the working middleware to it without restarting your design. It is part of the deliverable.

Some callers — internal services, monitoring, trusted partners — must not be rate-limited at all, and you cannot take the service offline to grant or revoke that exemption.

#### EXT-001: Allowlist bypass

Certain callers, identified by IP or user id, bypass all rate limits.

**Acceptance criteria:**
- An allowlisted caller is never rate-limited, no matter how many requests they make.
- The allowlist matches on the same kind of identifier used to key the limits.
- A non-allowlisted caller is still limited normally.
- The README documents how the allowlist is configured.

#### EXT-002: Change the allowlist at runtime

The allowlist can be updated while the server is running; changes take effect without a restart.

**Acceptance criteria:**
- The allowlist can be changed without restarting the server.
- Adding a caller to the allowlist takes effect on that caller's subsequent requests.
- Removing a caller re-applies normal limits on that caller's subsequent requests.
- The README documents how to view and change the allowlist at runtime.

## Suggested Build Order

You are building this from scratch, so follow this path. Build and test each phase before starting the next.

1. **Skeleton and one algorithm (Phase 1).** Get the middleware intercepting requests and the fixed window counter working in memory. Prove that the request after the limit is rejected and that the allowance resets at the next window. Keep state in memory for now.
2. **Speak HTTP correctly (Phase 2).** Add the 429, Retry-After, and X-RateLimit-Remaining headers.
3. **Second algorithm and configuration (Phase 3).** Add token bucket in memory, then make the algorithm and limits selectable per route.
4. **Name the problem, then fix it (Phase 4).** Write the distributed-state limitation into your README first, then move both algorithms behind Redis so all instances share one counter.
5. **Harden for concurrency last (Phase 5).** Make the check-and-update atomic so overlapping requests cannot over-admit — then prove it with the simulation. This is the steepest part; do it once everything else works.
6. **Allowlist when the injection lands (Extended).** Add the bypass first, then make the allowlist changeable without a restart.

## README.md Must Include

The README must include the following sections:

```markdown
# Rate Limiter Middleware

## What This Middleware Does

## Installation

## Running Tests

## Protecting a Route

## Configuring Limits Per Route

## Choosing an Algorithm (Token Bucket vs Fixed Window)

## The Response Headers

## In-Memory vs Redis (and the Distributed-State Limitation)

## Running the Concurrency Tests

## The Allowlist

## Known Limitations
```

## Grading Criteria

| Area | Weight |
|---|---|
| Algorithm correctness (token bucket + fixed window) | 25% |
| Concurrency safety (no over-admission) | 20% |
| Distributed-state handling (Redis production option + documented limitation) | 15% |
| HTTP header correctness (429 / Retry-After / X-RateLimit-Remaining) | 15% |
| Per-route configuration and middleware design | 10% |
| Concurrency simulation and edge-case testing | 10% |
| README documentation | 5% |

## Assessment Questions

During review, students should be able to answer:

1. What is the boundary burst problem in the fixed window algorithm, and does token bucket suffer from it?
2. How does the token bucket allow a burst but still enforce an average rate over time?
3. Why does in-memory storage break the rate limit once you run more than one instance of the service?
4. How does the Redis-backed version make the limit global again?
5. What is the race condition in a check-then-update, and what symptom does it produce for a rate limiter?
6. How did you make the check-and-update atomic, and why did one algorithm need more than a single store command?
7. What does each of your headers mean, and how is Retry-After computed differently for each algorithm?
8. What do you key the limit on (IP, API key, user id), and what are the trade-offs?
9. How does a route choose its algorithm and its limit?
10. How do your concurrency simulation tests prove the limiter never over-admits?