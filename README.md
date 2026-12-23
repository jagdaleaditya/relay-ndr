# Relay · Delivery recovery

Module 1 provides a Next.js status page and a PostgreSQL readiness endpoint. No model, cloud account, TMS key or paid service is required. Shipment workflows and multilingual model integration are planned for later modules.

## Run locally

Install Node.js 24 LTS, npm, Git and Docker with Compose v2. Start Docker. From this directory in Bash or Git Bash, run the following on first setup.

```bash
cp .env.example .env
npm ci
docker compose up -d --wait db
npm run dev
```

On PowerShell use `Copy-Item .env.example .env` for the first command. Keep an existing .env if you have already configured one.

Open http://localhost:3000 and click **Check again**. Expect **Database connected**. In a second terminal run the checks below.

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

No login is needed for the health page. Run `npm run format` to format changes. CI runs formatting, lint, strict type checking, tests, a production build and a database smoke test.
