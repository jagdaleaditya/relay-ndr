# How Relay recovers a failed delivery

[Project home](README.md) · [Evaluator](docs/evaluator.md) · [Test evidence](docs/results.md)

## Request paths

```mermaid
flowchart TB
  TMS["Dellivery sandbox"] -->|Webhook hint| Hook["Webhook handler"]
  Hook -->|Wake flag| DB[(PostgreSQL)]
  Cron["Supabase Cron and pg_net"] -->|Authenticated POST every two minutes| Work["Vercel worker"]
  Work -->|Read open NDR pages| TMS
  Work -->|Import and create greetings| DB
  Web["Signed customer chat"] --> Agent["Conversation service"]
  Eval["Evaluator API"] -->|Isolated tenant| Agent
  Desk["Operator desk"] -->|Handoff and reply| DB
  Agent <-->|Context, suppression and state| DB
  Agent -->|Filtered evidence when enabled| AI["Optional model adviser"]
  AI -->|Validated suggestion| Agent
  Agent -->|Confirmed change or opt-out| Writer["Operation ledger and verifier"]
  Writer -->|Persist operation| DB
  Writer <-->|Write and verify| TMS
```

The Next.js application serves the desk, web chat and evaluator. Local scripts run the poller and agent separately. The hosted deployment uses a scheduled route so work can continue while the developer's machine is off.

## Detect and greet

1. [The webhook](src/app/api/webhooks/tms/route.ts) checks its token and records a wake flag. Relay fetches the actual shipment details through the authenticated TMS feed.
2. [The worker](src/server/jobs.ts) uses a PostgreSQL advisory lock to skip overlapping runs. It handles due conversations, opens pending chats and processes up to eight pages per scan cycle. It runs another queue pass after a scan. After a completed scan, a new scan becomes eligible after six minutes or a webhook hint.
3. [The feed](src/server/tms/feed.ts) saves the page cursor with imported failures. It skips known immutable event IDs. A per-key limiter spaces TMS calls by at least 2.1 seconds. Retries and outages can extend scan time.
4. [The queue](src/server/outreach.ts) selects up to 500 unopened cases per pass. It prioritizes upcoming deadlines while reserving capacity for backlog. Transactions process groups of 50. A busy contact is deferred. After the contact lock is acquired, Relay reads suppression again. Only newly inserted waiting chats receive an encrypted greeting.
5. One reminder is due after the configured silence interval. Continued silence sends the case to the team. A human takeover pauses automation. STOP suppresses further contact even if the upstream opt-out needs review.

The scheduler needs a direct database connection or a session pooler for session-level locks. The worker has time budgets. Batch sizes are upper bounds.

## From request to verified write

```mermaid
sequenceDiagram
  participant C as Customer
  participant A as Relay
  participant P as PostgreSQL
  participant T as TMS
  C->>A: Request another delivery
  A->>P: Save validated proposal
  A-->>C: Ask for date and slot confirmation
  C->>A: Explicit approval
  A->>P: Reserve operation and stable UUID
  A->>T: Submit with Idempotency-Key
  alt Shipment matches request
    T-->>A: Updated shipment
    A->>P: Mark verified
    A-->>C: Confirm outcome
  else Response lost or ambiguous
    A->>T: Read shipment state
    alt Already applied
      A->>P: Mark verified
      A-->>C: Confirm outcome
    else Still uncertain
      A->>T: Bounded retry with original key
      A->>P: Record verified result or send to review
    end
  end
```

[The engine](src/server/agent/engine.ts) removes stale proposals when the customer changes direction. It validates dates in India Standard Time. [The writer](src/server/tms/actions.ts) persists an encrypted payload under a unique tenant, NDR and action kind. A conflicting payload goes to review. Before retrying an uncertain write, Relay checks the current shipment. The same UUID is reused for up to four write attempts. The design depends on upstream idempotency support.

## Model and data boundaries

The local classifier and scheduling rules handle routine turns. The optional Cloudflare and Groq adapters receive filtered logistics terms or structured schedule signals. A model cannot approve an action. The server checks the schema, permitted actions, dates, explicit preferences and excluded slots. On an unclear choice the agent asks again. [AI usage](docs/ai-usage.md) explains the development process and [provider settings](docs/module-6.md) cover quotas.

PostgreSQL stores tenant-scoped shipments, failures, chats, messages, operations and timeline events. Sensitive payloads are encrypted by the application. Operational identifiers and timestamps remain queryable. A signed link grants access to one customer conversation. Operator sessions use a separate trust boundary. Evaluator sessions use a distinct tenant namespace and expiring IDs. The upstream sandbox is still shared when callers reuse a TMS key. Use a separate evaluation key.

## What the metrics mean

The overall timing metric includes historical failures. The startup cohort contains attempts before the tenant's first recorded import. The later cohort still measures from the failed attempt, including polling time. Import-to-greeting time isolates internal processing. Insights counts verified non-return actions as rescues. It cannot measure final delivery or causal savings without downstream outcomes.

## Data model

The diagram follows the foreign keys in [the SQL migrations](migrations). A shipment can fail more than once. Each failure can have one conversation and multiple write attempts recorded against its operations.

```mermaid
erDiagram
    TENANTS ||--o{ SHIPMENTS : owns
    TENANTS ||--o{ SUPPRESSED : blocks
    TENANTS ||--o{ BRAND_RULES : configures
    SHIPMENTS ||--o{ FAILURES : incurs
    FAILURES ||--o| CHATS : opens
    FAILURES ||--o{ OPERATIONS : tracks
    FAILURES ||--o{ TIMELINE : records
    CHATS ||--o{ MESSAGES : contains
    CHATS ||--o| EVAL_SESSIONS : isolates
    TENANTS {
      text id PK
      int page
    }
    SHIPMENTS {
      text tenant PK,FK
      text awb PK
    }
    FAILURES {
      text tenant PK,FK
      text ndr PK
      text awb FK
      timestamptz attempted
    }
    CHATS {
      uuid id PK
      text tenant FK
      text ndr FK
      text state
      timestamptz due
    }
    OPERATIONS {
      text tenant PK,FK
      text ndr PK,FK
      text kind PK
      uuid id UK
      int attempts
      text state
    }
    MESSAGES {
      bigint seq PK
      uuid chat FK
      text sender
    }
    EVAL_SESSIONS {
      uuid id PK
      uuid chat FK,UK
    }
```

A failure references a shipment by `(tenant, awb)`. Chats, timeline events and operations reference a failure by `(tenant, ndr)`. The unique pair on chats prevents duplicate conversations. The operation key adds the action kind, so a retry can reuse the same UUID. Suppression is keyed by tenant and contact, allowing it to cover later failures.

## Engineering trade-offs

| Choice                             | Benefit                                                                                 | Cost and mitigation                                                                                          |
| ---------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Scheduled scans plus webhook hints | A lost webhook can be recovered by polling                                              | Pagination and rate limits delay discovery. Measure failure-to-import and import-to-greeting separately.     |
| Rules with optional AI advice      | Explicit exclusions and consent remain enforceable during provider outages              | Unfamiliar phrasing can require clarification. Escalate persistent uncertainty and add regression cases.     |
| Operation ledger and read-back     | Reconcile uncertain writes before repeating a change                                    | Additional calls consume quota. Conflicting changes need an operator.                                        |
| Isolated public demo               | Anyone can inspect real decision logic without credentials or customer data             | Browser-only previews cannot demonstrate live persistence. The evaluator API and local desk cover that path. |
| In-app pilot                       | Tests the recovery workflow without collecting payment or operating a messaging channel | No proof of receipt or final delivery. Report verified actions separately from delivery outcomes.            |

### Free chat isolation

The browser and server share [conversation rules](src/server/agent/conversation.ts), the local classifier and IST calendar. The [server entry point](src/server/agent/engine.ts) injects the optional interpreter. The [public simulator](src/app/demo/sandbox.ts) supplies one synthetic shipment, a fixed clock and a local PIN check. It never imports a writer or sends the transcript to an API. Only the current page holds the conversation. It is discarded on reset, reload or language change. No simulator state authorizes an operator session or a sandbox write.
