-- KEYS[1] = bucket key
-- ARGV[1] = capacity
-- ARGV[2] = refillRatePerSecond
-- ARGV[3] = now (ms)
-- ARGV[4] = ttlSeconds

local capacity = tonumber(ARGV[1])
local refillRate = tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local ttl = tonumber(ARGV[4])

local raw = redis.call("GET", KEYS[1])
local tokens
local lastRefill

if raw then
  local state = cjson.decode(raw)
  tokens = state.tokens
  lastRefill = state.lastRefillTimestamp
else
  tokens = capacity
  lastRefill = now
end

local elapsedSeconds = (now - lastRefill) / 1000
local refilled = math.min(capacity, tokens + (elapsedSeconds * refillRate))

local allowed
local tokensAfter
if refilled >= 1 then
  allowed = 1
  tokensAfter = refilled - 1
else
  allowed = 0
  tokensAfter = refilled
end

local newState = cjson.encode({ tokens = tokensAfter, lastRefillTimestamp = now })
redis.call("SET", KEYS[1], newState, "EX", ttl)

return { allowed, tostring(tokensAfter), tostring(refilled) }