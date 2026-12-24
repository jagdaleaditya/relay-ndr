# Relay architecture

## Module 1

```mermaid
flowchart LR
  Browser -->|GET /api/health| Next[Next.js Node runtime]
  Next -->|Validate URL| Zod
  Next -->|SELECT 1| Postgres[(PostgreSQL 16)]
```

The page runs an uncached readiness check on load and on demand. Only the server reads DATABASE_URL. A process-local pool caps connections at four. Bounded connection and query timeouts keep failures visible. Missing configuration or a failed query returns HTTP 503 with a safe status and timestamp. A configuration change requires a process restart.

## Modules 2 and 3

A TypeScript worker shares PostgreSQL and domain logic with the web app. PostgreSQL due times drive reminders. A poller reconciles missed webhooks within the sandbox limit of 30 requests per minute per key. Prioritize confirmed actions over imports. Persist an operation before making its external call and reuse its key on retry. Verify ambiguous outcomes before confirming success.

Logical data model implemented by migrations/001.sql and migrations/002.sql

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

A local character trigram model and deterministic rules interpret messages. An optional loopback Ollama adapter can classify allowlisted terms with Qwen. Never switch to paid inference. Keep unmasked addresses, phone numbers, names and credentials out of prompts. Business logic owns validation, consent and all TMS writes. On quota exhaustion or low confidence, use localized clarification or human review.

A single application and worker simplify ownership and transactions. Free hosting can sleep, which could delay reminders. Validate deployment uptime and costs before choosing a host.

## Customer and operator channels

Customer URLs carry a signed chat capability in the fragment. The API checks expiry and tenant, then compares the last seen message number inside the contact lock. The same lock serializes automated decisions, desk messages, reminders and handoffs. STOP takes precedence over manual ownership. A release clears pending proposals. The operator session is an HTTP-only cookie. The application polls PostgreSQL through uncached routes, using a feed revision to skip unchanged lists. The desk exposes metadata and selected conversations only for the configured tenant.

## Decision boundaries

The agent reads brand_rules by tenant and brand on each new conversation and customer turn. It checks language, confirmation and proposed action against current policy. STOP bypasses brand restrictions. In-flight writes still reconcile against their original operation to avoid duplicates.

For unresolved intents and on-demand operator summaries the server can project up to 32 logistics words to Workers AI and fall back to Groq. A strict intent enum is the only accepted model output. The model has no tools or database access. Operator notes combine that intent with local message counts and conversation state. Both providers use one installation-wide ai_calls ledger. A short PostgreSQL advisory transaction serializes quota reservations per provider and releases the lock before HTTP. Failed attempts consume reservations.

The desk uses the existing signed session for POST requests to /api/desk?insights. Replay runs in process with a fixed clock and simulated PIN availability. Keep data/sample_conversations.jsonl outside Git and mount it privately at runtime. A deployment must retain the web runtime, database, poller and agent worker.
