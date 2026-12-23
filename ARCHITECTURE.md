# Relay architecture

## Module 1

```mermaid
flowchart LR
  Browser -->|GET /api/health| Next[Next.js Node runtime]
  Next -->|Validate URL| Zod
  Next -->|SELECT 1| Postgres[(PostgreSQL 16)]
```

The page runs an uncached readiness check on load and on demand. Only the server reads DATABASE_URL. A process-local pool caps connections at four. Bounded connection and query timeouts keep failures visible. Missing configuration or a failed query returns HTTP 503 with a safe status and timestamp. A configuration change requires a process restart.

## Planned modules

A TypeScript worker will share PostgreSQL and domain logic with the web app. A durable queue will process reminders and reconcile missed webhooks within the sandbox limit of 30 requests per minute per key. Prioritize confirmed actions over imports. Persist an operation before making its external call and reuse its key on retry. Verify ambiguous outcomes before confirming success.

Proposed data model, pending migrations in later modules

```mermaid
erDiagram
 TENANT ||--o{ SHIPMENT : owns
 SHIPMENT ||--o{ NDR : encounters
 NDR ||--o| CONVERSATION : starts
 CONVERSATION ||--o{ MESSAGE : contains
 CONVERSATION ||--o{ OPERATION : requests
 SHIPMENT ||--o{ EVENT : records
```

Use tenant-scoped identifiers. Serialize conversation changes and enforce opt-outs before every send. The customer interface and evaluator will share the same handlers.

## AI budget and boundaries

Use an open model for language and intent extraction through a verified free provider tier or local inference. Evaluate the provider's licensing, privacy and quota terms before connecting it. Never switch to paid inference. Keep unmasked addresses, phone numbers, names and credentials out of prompts. Business logic owns validation, consent and all TMS writes. On quota exhaustion or low confidence, use localized clarification or human review.

A single application and worker simplify ownership and transactions. Free hosting can sleep, which could delay reminders. Validate deployment uptime and costs before choosing a host.
