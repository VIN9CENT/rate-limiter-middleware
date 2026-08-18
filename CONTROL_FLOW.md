# Rate Limiter Control Flow

## Mermaid Flowchart

```mermaid
flowchart TD
    A["HTTP Request Received"] --> B["rateLimiter Middleware Invoked"]
    B --> C["Generate Caller Key<br/>(IP address or custom)"]
    C --> D["Check Allowlist<br/>isAllowlisted(key)?"]

    D -->|YES| E["Skip Rate Limiting"]
    E --> F["Call next()"]
    F --> G["Route Handler Executes"]
    G --> H["HTTP Response with<br/>Route Data"]

    D -->|NO| I["Algorithm Selection<br/>config.algorithm?"]

    I -->|fixedWindow| J["Fixed Window Algorithm"]
    I -->|tokenBucket| K["Token Bucket Algorithm"]

    J --> J1["Calculate Window ID<br/>windowId = floor(now/windowSize)"]
    J1 --> J2["Increment Counter<br/>store.increment()"]
    J2 --> J3["Check: count ≤ limit?"]
    J3 -->|YES| J4["allowed = true"]
    J3 -->|NO| J4_2["allowed = false"]
    J4 --> J5["Calculate remaining<br/>& retryAfter"]
    J4_2 --> J5
    J5 --> RESULT["Return RateLimitResult"]

    K --> K1["Get Bucket State<br/>or Create New"]
    K1 --> K2["Calculate Refilled Tokens<br/>elapsed * refillRate"]
    K2 --> K3["Check: tokens ≥ 1?"]
    K3 -->|YES| K4["allowed = true<br/>Consume 1 Token"]
    K3 -->|NO| K4_2["allowed = false"]
    K4 --> K5["Calculate remaining<br/>& retryAfter"]
    K4_2 --> K5
    K5 --> RESULT

    RESULT --> L["Set Rate Limit Headers<br/>X-RateLimit-Remaining"]

    L --> M["Check: allowed?"]

    M -->|true| N["Call next()"]
    N --> G

    M -->|false| O["sendRateLimitExceeded()"]
    O --> P["HTTP 429<br/>Retry-After Header"]
    P --> Q["JSON Error Response"]
    Q --> R["Return Early"]

    H --> S["Response Sent to Client"]
    Q --> S

    style A fill:#dbeafe,stroke:#1d4ed8,color:#111827,stroke-width:1.5px
    style E fill:#dcfce7,stroke:#15803d,color:#111827,stroke-width:1.5px
    style P fill:#fecdd3,stroke:#be123c,color:#111827,stroke-width:1.5px
    style Q fill:#fbcfe8,stroke:#9d174d,color:#111827,stroke-width:1.5px
    style S fill:#fef3c7,stroke:#b45309,color:#111827,stroke-width:1.5px
    style J fill:#ede9fe,stroke:#7c3aed,color:#111827,stroke-width:1.5px
    style K fill:#ccfbf1,stroke:#0f766e,color:#111827,stroke-width:1.5px
    style I fill:#e2e8f0,stroke:#475569,color:#111827,stroke-width:1.5px
    style D fill:#f1f5f9,stroke:#334155,color:#111827,stroke-width:1.5px
    style M fill:#f8fafc,stroke:#475569,color:#111827,stroke-width:1.5px
    style RESULT fill:#fef2f2,stroke:#dc2626,color:#111827,stroke-width:1.5px
```

---

## Key Decision Points

| Point           | Condition               | Outcome                              |
| --------------- | ----------------------- | ------------------------------------ |
| Allowlist Check | Key in allowlist?       | Skip all rate limiting               |
| Algorithm       | Config specifies?       | Execute Fixed Window or Token Bucket |
| Window/Bucket   | Count/Tokens available? | Allow or Block request               |
| Response        | Request allowed?        | Proceed to handler or return 429     |

---

## Error Handling Path

```mermaid
flowchart TD
    A["Store Operation<br/>(Redis/Memory)"] --> B["Try Block Executes"]
    B --> C{"Error Occurs?<br/>e.g., Redis Down"}

    C -->|NO| D["Return Result"]
    D --> E["Continue Normal Flow"]

    C -->|YES| F["Catch Block"]
    F --> G["Log Error<br/>console.error()"]
    G --> H["Call next()"]
    H --> I["Fail Open:<br/>Allow Request Through"]
```
