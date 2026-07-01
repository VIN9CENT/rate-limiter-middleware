-- KEYS[1] = window key
-- ARGV[1] = ttlSeconds

local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
return count