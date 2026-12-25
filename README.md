# Relay · Delivery recovery

[Live operator desk](https://relay-ndr-ashy.vercel.app/) · [Try the evaluator](docs/evaluator.md) · [Architecture](ARCHITECTURE.md) · [Test results](docs/results.md) · [AI usage](docs/ai-usage.md)

When a courier misses a delivery, Relay opens a chat, asks the customer what should change and verifies the agreed action in the transport management system (TMS). Operators can take over a conversation and see exactly what the courier system accepted.

Built for the **Dellivery non-delivery report (NDR) pilot** with Next.js, TypeScript and PostgreSQL. The hosted pilot uses Vercel and Supabase in Mumbai. The core conversation flow runs without a paid model key.

## Reviewer access and test logins

**[Open the interactive demo](https://relay-ndr-ashy.vercel.app/demo)** in a private window. No username, password or sandbox key is needed. The demo uses four fictional shipments and a fixed clock. It runs the conversation engine offline and stops before any external write.

1. In **Free chat**, pick Hindi, Tamil, Hinglish or English. Type a fictional request or choose a suggestion and press Send. For example, try `कल सुबह नहीं, शाम को आना`. Check that the proposed slot is **evening**. Each language switch resets the chat.
2. Reply `हाँ` to preview 25 December 2026, evening. Reset for a new case. Try **Correct address** with the sample Mumbai PIN 400069, **Prepaid** or **Human help**. Use **Guided example** for a fixed accept/decline comparison.
3. Choose **View sample dashboard**, select a language and open a shipment. The dashboard shows a fixed snapshot, so exploring a reply leaves the counts unchanged.

| Access               | How to test                                                                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public demo          | Open `/demo` or use **Explore the demo** below operator sign-in. No account or setup.                                                                                                                                                                                                       |
| Local operator desk  | After local setup below, use `npm run dev` on localhost with both operator variables empty for automatic local access. To test the sign-in screen, set a unique 16–128 character `OPS_PASSWORD` in your ignored `.env`, leave `OPS_USERS_JSON` empty and restart. Enter that password only. |
| Hosted operator desk | Authorized operators sign in with their private desk password. The public demo grants no desk permissions.                                                                                                                                                                                  |
| Live evaluator       | Use [the two-request walkthrough](docs/evaluator.md) with a dedicated sandbox key and an open AWB. Confirming can change the sandbox shipment.                                                                                                                                              |

## Feature status

| Area                                       | Status                 | What reviewers can verify                                                                                                                                       |
| ------------------------------------------ | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Detection and outreach                     | Implemented            | Paginated polling, webhook wake-up, one reminder and escalation. [Timing evidence](docs/results.md) covers one new event and the historical backlog separately. |
| Customer conversations                     | Implemented            | Four languages, corrections, slot validation and confirmation. Try the demo or the signed chat in local setup.                                                  |
| Shipment writes                            | Implemented in sandbox | Reattempt, address, payment mode, return and opt-out. [API names and checks](docs/evaluator.md#interface-reference).                                            |
| Operator inbox                             | Authenticated          | Takeover, replies and timeline. Use a local test shipment and confirm automation pauses on takeover.                                                            |
| Analytics and brand controls               | Authenticated          | Explore Insights, group by language, review response times and test brand rules locally. [Walkthrough](docs/module-6.md).                                       |
| AI assistance                              | Optional               | Compare AI examples and inspect the source label. Offline replay and hosted inference have separate evidence in the [AI usage log](docs/ai-usage.md).           |
| External messaging and real-world outcomes | Outside pilot          | In-app greetings do not establish receipt. Actual delivery, collected payment and causal savings need downstream evidence.                                      |

Use the [environment template](.env.example) for local setup. Never commit a populated environment file.

![Relay operator overview showing failed deliveries, contact status, failure reasons and language mix](docs/screens/overview.png)

_Sandbox snapshot. The operator desk requires a password. Reviewers can use the [evaluator API](docs/evaluator.md) with their own sandbox key and shipment number._

## Try a difficult delivery request

> **Customer** · मुझे कल शाम को डिलीवरी चाहिए, सुबह मैं घर पर नहीं रहूँगा।
>
> **Meaning** · I want delivery tomorrow evening. I won't be home in the morning.

On an eligible day, Relay proposes **evening** and asks for confirmation. If the customer says “हाँ लेकिन अगर मैं घर पर नहीं मिला तो क्या होगा?” it explains what could happen and leaves the shipment unchanged. A clear yes to a valid proposal allows the write. Relay checks the returned shipment before reporting success.

This example came from a real pilot test. An earlier version chose the rejected morning slot in both Hindi and Tamil. [Regression tests](tests/slots.test.ts) now cover negation, corrections, ambiguous choices and conditional replies.

## What the desk can resolve

| Customer need               | What Relay does                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| Try again                   | Offers morning, afternoon or evening from today through three days ahead in India. Excludes Sundays. |
| Fix the address             | Collects a house number, landmark and PIN. Checks the delivery area with the TMS before writing.     |
| Switch from cash to prepaid | Requests a payment link through the TMS. Payment can still be pending.                               |
| Refuse the parcel           | Asks for confirmation before recording a return to origin.                                           |
| Ask for a person            | Hands the conversation to the desk and pauses automated replies.                                     |
| Stop messages               | Records suppression, requests the TMS opt-out and sends no further chat reply.                       |

Customers can use English, Hindi, Hinglish or Tamil. The parser also recognizes common Romanized Tamil phrases. A missing language preference defaults to English. The customer can change language in chat.

<details>
<summary>See the customer chat and operator inbox</summary>

### Customer chat

![Customer view with shipment context, language selector, rescheduling and address correction](docs/screens/chat.png)

### Operator inbox

![Operator view with conversation queue, customer messages and shipment timeline](docs/screens/inbox.png)

These screenshots use sandbox records. Chat links contain private access tokens and are deliberately omitted.

</details>

## Evidence from the pilot

| Check                              | Observed result                                                             |
| ---------------------------------- | --------------------------------------------------------------------------- |
| Automated suite                    | 155 tests passed across 11 files                                            |
| Supplied development conversations | 300 of 300 matched expected outcomes, including 21 simulated silent cases   |
| Fresh event on the deployed worker | One in-app greeting after **12 min 52.408 s**                               |
| Original startup backlog           | All 2,000 received a greeting late. All attempts predated the first import. |

The fresh event is one measurement. The 30-minute goal measures time from the failed attempt to the first in-app greeting. The pilot has no external SMS or WhatsApp delivery receipts. A verified recovery action also does not establish final delivery. [See timing, methodology and limitations](docs/results.md).

## Run locally

Use Node.js 24, npm, Git and Docker Compose v2. Start Docker first. These commands use PowerShell in a fresh checkout.

```powershell
git clone https://github.com/jagdaleaditya/relay-ndr.git
Set-Location relay-ndr
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm ci
docker compose up -d --wait db
npm run db:migrate
npm run setup:tms
npm run tms:sync
npm run dev
```

Setup contacts the Dellivery sandbox and creates a tenant when a key is missing. It stores the key and encryption secret in the local, ignored `.env`. Preserve that file. The initial paginated sync may take several minutes.

1. Open [localhost:3000](http://localhost:3000) and check [database readiness](http://localhost:3000/api/health).
2. In another terminal at the project root, run `npm run chat:link`. Open the printed private URL to test one conversation. Use an open sandbox shipment and decline the proposal for a no-booking demo.
3. For continuous local operation, run `npm run agent` and `npm run tms:poll` in separate additional terminals. Use the scheduled worker on the hosted database. Keep local processes on local PostgreSQL.

Stop the dev server before building. The first two checks below work without pilot data or hosted inference.

```powershell
npm run check
npm run build
npm run test:write
npm run test:agent
npm run test:security
node --env-file=.env --import tsx scripts/verify-outreach.ts
```

The integration tests need migrated local PostgreSQL. The optional `npm run benchmark` also needs the organizer-provided `data/sample_conversations.jsonl`. Keep the dataset, customer links, database URLs and credentials out of Git.

## Engineering guide

- [System design and failure recovery](ARCHITECTURE.md) · [Evaluator API](docs/evaluator.md) · [Verification record](docs/results.md)
- [Pilot requirements](docs/discovery.md) · [Customer chat](docs/module-4.md) · [Operator workflows](docs/module-5.md)
- [Model selection and quotas](docs/module-6.md) · [AI development log](docs/ai-usage.md)
- [Security and key rotation](docs/security.md) · [Deployment and scheduling](docs/deployment.md)
