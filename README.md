# Relay · Delivery recovery

Relay combines a multilingual customer chat, a recovery dashboard, PostgreSQL and the Dellivery sandbox. First complete the setup below, then follow [TMS setup](docs/module-2.md), [agent setup](docs/module-3.md), [customer chat](docs/module-4.md) and [operations desk](docs/module-5.md). No paid inference key is required.

## Run locally

Install Node.js 24 LTS, npm, Git and Docker with Compose v2. Start Docker. From this directory in Bash or Git Bash, run the following on first setup.

```bash
cp .env.example .env
npm ci
docker compose up -d --wait db
npm run dev
```

On PowerShell use `Copy-Item .env.example .env` for the first command. Keep an existing .env if you have already configured one.

Complete the migrations and sandbox setup before opening http://localhost:3000. The homepage is the recovery desk. The health check is at the API URL below. In a second terminal run the checks below.

```bash
curl -i http://localhost:3000/api/health
npm run check
```

Expect HTTP 200 and a connected database. To exercise failure handling, run `docker compose stop db` and check again. Expect 503 and an unavailable status. Restore with `docker compose up -d --wait db`. Stop the dev server with Ctrl+C before running a production build.

```bash
npm run build
npm start
```

Use `docker compose down` to stop local PostgreSQL and retain its named volume. The database binds to loopback port 5433. If that port is busy, change both compose.yaml and DATABASE_URL in .env and restart both services. The example credentials are for local development only. Never commit .env, real keys, pilot archives or customer records.

## Project notes

- [Discovery](docs/discovery.md)
- [Architecture and planned data model](ARCHITECTURE.md)
- [AI usage](docs/ai-usage.md)

Local development needs no login. Set OPS_PASSWORD for a production build at runtime. Run `npm run format` to format changes. CI runs formatting, lint, strict type checking, tests, a production build and a database smoke test.

## Insights and AI

Run `npm run db:migrate` before restarting the web app and workers. See [Module 6](docs/module-6.md) for the optional free-account providers, private evaluation data, policy controls and metrics. Local operation requires no hosted AI.

## Security

See [operator access, request limits, private links and key rotation](docs/security.md). Run `npm run test:security` against local Compose after migrations. It uses a disposable PostgreSQL schema and simulated TMS responses. No live sandbox writes are required.
