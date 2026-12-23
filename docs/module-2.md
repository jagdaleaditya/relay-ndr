# Module 2 · TMS integration

From the project root with Node 24+ and local .env from Module 1, run each command in order. Stop if any fails.

```powershell
npm ci
docker compose up -d --wait db
npm run db:migrate
npm run setup:tms
npm run tms:sync
npm run tms:status
npm run test:write
npm run check
```

Setup creates a sandbox tenant only when the key is missing. It stores the key and a random encryption secret in .env. Keep a secure backup. Never replace that file with .env.example. A fresh sandbox has 2,000 seeded failures. A sync reads open events, typically 40 pages over about two minutes. Page commits include the checkpoint. Rerunning upserts by tenant and NDR. The write test uses a separate synthetic tenant and simulated transport with real PostgreSQL. It does not book a delivery.

Run `npm run tms:poll` in a separate terminal for ongoing reconciliation. Press Ctrl+C to stop. Optionally set WEBHOOK_URL to your public HTTPS origin plus /api/webhooks/tms, then run `npm run tms:webhook` once. Redact URL query strings in access logs. Notifications only wake the poller. They cannot inject shipment data. Polling also works without a public URL.

The client shares a per-key 2.1 second request interval across processes. It respects Retry-After, backs off on reads and checks shipment state following uncertain writes. Each NDR and action kind has a persistent UUID. Different payloads for an existing operation require review. Avoid running multiple pollers for one tenant. The worker needs a direct PostgreSQL connection for session locks.
