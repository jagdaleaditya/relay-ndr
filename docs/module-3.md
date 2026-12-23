# Module 3 · Conversation service

Apply Module 2 first. Keep your existing .env and run these commands in PowerShell, from the same project root.

```powershell
npm run db:migrate
npm run check
npm run test:agent
$env:ENABLE_EVAL = "true"
npm run dev
```

Use another terminal in the project folder to run `npm run test:api`. It starts a chat for a synced AWB, requests an evening delivery in Hinglish, checks the proposed date and declines the proposal. It stores the chat and makes no booking. Close the dev server before running `npm run build`. Keep ENABLE_EVAL=true on the judge deployment. Disable these public evaluator routes outside evaluation. Protect the deployment with request size and rate limits, TLS and redacted logs. Conversation IDs are private bearer capabilities. Never post keys or IDs in issues.

## Running the pilot

Keep `npm run tms:poll` and `npm run agent` running in separate processes alongside the web server. The poller continuously fetches open NDRs for TMS_API_KEY. The agent creates chats for synced NDRs and checks due tasks across tenants. It stores greetings and reminders in the web chat message table. There is no outbound SMS or WhatsApp provider. The browser chat and operator screens are later modules.

A new silence interval defaults to 30 minutes. The worker records one reminder, then moves a still silent chat to ops after another interval. REMINDER_MINUTES sets the length in minutes. The database test accelerates time for one isolated synthetic case. STOP persists suppression before calling the sandbox and returns an empty list even on subsequent requests. A failed remote opt-out remains visible in operations for manual review. The pilot brief requires no further messages, although the sample label mentions one acknowledgment.

## Evaluator contract

- POST /api/eval/conversations accepts JSON fields awb and tms_api_key. Returns conversation_id and messages.
- POST /api/eval/conversations/{id}/messages accepts text and returns messages. Every entry has a text field. A confirmation waits for write verification or explicit handoff.
- The sandbox client reads credentials only on the server. It persists them encrypted so that future messages and interrupted operations can use the correct tenant. Back up RELAY_SECRET separately.

## Free local inference

The included classifier uses cosine similarity on character trigrams over a small original set of multilingual intent examples. It runs in-process and needs no token. This is a small classifier, not a hosted LLM. For optional local generative inference, install Ollama from https://ollama.com, run `ollama pull qwen2.5:0.5b`, and set USE_OLLAMA=true in .env. Restart the server. Keep Ollama on the same machine as the server. Only allowlisted keywords from low-confidence requests reach that local endpoint. Timeouts fall back to rules. No paid fallback or hosted inference is configured.

## Reproduce the sample check

Privately extract sample_conversations.jsonl under data/ and run `npm run benchmark`. It exercises interactive outcomes and supplied action fields with the local classifier, a fixed Monday clock and simulated serviceability for six-digit pins. It excludes empty conversations. Test reminder behaviour separately with `npm run test:agent`. This is a development regression set with repeated phrasing. It cannot measure unseen conversational accuracy. The live API checks actual pincode serviceability. The original shipment city is retained, so cross-city changes need review.
