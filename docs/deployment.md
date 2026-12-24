# Relay Module 7 • Mumbai deployment

Use a personal, noncommercial demo on Vercel Hobby and an empty Supabase Free project in Mumbai with Data API disabled. Keep billing upgrades off. Use only the synthetic pilot. No Windows service needs to stay running after deployment. The production demo gets its own new sandbox, passwords and encryption key. Local conversations stay local.

## 1. Install in Windows PowerShell 5.1

Save relay-deploy.zip to Downloads. Stop local Next and workers with Ctrl+C. Leave Docker Desktop running. Execute one block at a time in VS Code, stopping on errors.

```powershell
Set-Location "$HOME\Downloads\relay-module-1\relay-ndr"
git status
git log -1 --oneline
$kit = "$HOME\Downloads\relay-deploy"
Expand-Archive -LiteralPath "$HOME\Downloads\relay-deploy.zip" -DestinationPath $kit
git apply --check "$kit\relay-deploy.patch"
```

Expect a clean checkout at 38b180a and a silent patch check. Only then apply once.

```powershell
git apply "$kit\relay-deploy.patch"
git check-ignore .env .env.cloud
docker compose up -d --wait db
npm run db:migrate
npm run check
npm run test:security
npm run build
npm run benchmark
```

Both private files must be ignored. Expect migration 006, passing tests, PostgreSQL verification, successful build and 300 replay cases. No dependency changes. Local migration adds a jobs table.

## 2. Prepare the separate database

Confirm free AI accounts before enabling them. The helper copies enabled free-only AI settings from local .env. For offline classification set AI_ENABLED=false in .env.cloud before importing to Vercel. Keep AI_ALLOW_PAID=false. Provider plans determine billing.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\cloud-init.ps1
```

This one process runs the included script. Both prompts hide input. First paste the complete original session pooler URI (postgresql, port 5432, literal [YOUR-PASSWORD]). Second paste the actual raw password without brackets or quotes. Press Enter after each. The helper percent-encodes it, requires verified TLS and checks that Relay is absent. It creates a hosted TMS sandbox, writes a new ignored .env.cloud and refuses to overwrite it. Keep that file private, back it up securely and do not rename it to .env. Do not share terminal secrets or screenshots of this file. If TLS fails, check the session host and trusted certificate chain. Never disable verification.

```powershell
npm run cloud:prepare
```

This reads data/sample_conversations.jsonl, applies pending migrations in Supabase, stores replay results without conversation text and imports shipments. It can take several minutes. After interruption rerun cloud:prepare only. Verify the total across reasons is 2,000. Rerun preparation when updating replay logic. The hosted replay view uses that snapshot and hybrid probes still run live.

## 3. Commit

```powershell
$kit = "$HOME\Downloads\relay-deploy"
git status
git --literal-pathspecs add --pathspec-from-file="$kit\changes.txt"
git --no-pager diff --cached --check
git --no-pager diff --cached --name-only
```

Review the list against changes.txt. Only .env.example may appear among environment files. Never stage the cloud file, backups, passwords or raw conversations.

```powershell
git commit -m "feat: add scheduled recovery jobs and Mumbai deployment checks"
git push origin main
git status
```

## 4. Deploy on Vercel

Use New Project, import jagdaleaditya/relay-ndr from GitHub, Next.js, root ./, Node 24.x, Fluid compute enabled, Hobby. Leave defaults for installation and output. vercel.json selects bom1 and npm run build. In Environment Variables use Import .env with your private .env.cloud or paste key/value pairs privately. Restrict secrets to Production. If the import screen cannot restrict scope, create the project with no secrets first, add Production variables in Settings and redeploy main. Never put keys in NEXT_PUBLIC variables. Confirm each value and that the URL ends in ?sslmode=verify-full. Check deployment logs for region and runtime. Keep previews isolated. The stable production URL must allow unauthenticated requests to the evaluator and health APIs. Keep Relay's own operator authentication enabled.

## 5. Schedule on Supabase

In the Mumbai project's Integrations or Database Extensions enable pg_cron and pg_net. In Vault create a secret named relay_worker with just the value of CRON_SECRET from .env.cloud. Never put the secret in the SQL editor. Use a dedicated project with trusted admins only. pg_net can temporarily queue plaintext headers. Replace YOUR-PROJECT.vercel.app below with your exact, stable production domain. Confirm it is your deployment before running this SQL once as postgres.

```sql
select cron.schedule('relay-work', '*/2 * * * *', $job$
  select net.http_post(
    url := 'https://YOUR-PROJECT.vercel.app/api/internal/work',
    headers := jsonb_build_object('Content-Type','application/json',
      'Authorization','Bearer ' || decrypted_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  ) from vault.decrypted_secrets where name = 'relay_worker';
$job$);
```

After 2–4 minutes check actual HTTP responses and worker progress in the SQL editor.

```sql
select status_code, timed_out, created from net._http_response order by created desc limit 5;
select last_success, cleaned_at from public.relay_jobs;
select count(*) as opened from public.chats;
```

Expect HTTP 200, a recent last_success and rising chat counts. A 401 means check Vault and Vercel secrets and deployment protection. If needed stop the schedule with SELECT cron.unschedule('relay-work'); and fix configuration. A scheduled SQL success alone does not prove HTTP success. Each cycle prioritizes due evaluation turns, then opens up to 500 queued chats in groups of 50. An active scan reads up to eight pages and runs a second queue pass. The existing two-minute job resumes the scan until complete. A webhook can trigger another scan. Otherwise the next scan becomes eligible six minutes after the previous completion. This increases TMS traffic and function runtime. Review usage after enabling the release. Reminders may lag under load. A failed page resumes from the last committed cursor. Overlapping invocations skip work under a session lock. No local workers against the hosted DB.

## 6. Verify

```powershell
npm run cloud:check -- https://YOUR-PROJECT.vercel.app
```

Expect 200, 200, 200, 401, 400, 400. This checks availability, database, worker authorization and malformed evaluator requests. It does not test a successful delivery change. Open the production URL in incognito, sign in privately with OPS_PASSWORD, check shipments, open a signed chat and check the timeline after a reply. Test a real sandbox evaluation and write-back separately before submission. Never publish admin credentials. Arrange separate restricted operator access for reviewers.

Monitor usage on both platforms, particularly CPU, database size and outbound traffic. Two-minute scheduling uses about 21,600 requests per 30 days before visitors. Free tiers can throttle, suspend or pause. Cold starts are possible. Review metrics through January 31. Session mode is necessary for session locks. Each warm app instance can use six pooled database connections plus one health connection. Monitor connection pressure. The supplied database login has elevated access. Use a dedicated least-privilege role and review access controls before handling real customers.

[Function limits](https://vercel.com/docs/functions/limitations) • [Hobby](https://vercel.com/docs/plans/hobby) • [Regions](https://vercel.com/docs/regions) • [Supabase scheduling](https://supabase.com/docs/guides/functions/schedule-functions) • [Poolers](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Contact timing

In Insights → Performance, the overall percentage includes imported history. The startup backlog contains attempts before the first recorded NDR import for that tenant. The second measure uses attempts from that first import onward. Both measure from the failed attempt to the first automated in-app greeting. The separate import-to-greeting delay is a processing diagnostic. Neither metric proves delivery to a phone. Pending alerts use the selected period and the browser clock. Clock skew, opt-outs, and operator-only cases can affect interpretation. The batch skips busy contacts until another run and reserves space for historical records. A large burst can still take multiple cycles.

Run the optional local PostgreSQL integration test with `node --env-file=.env --import tsx scripts/verify-outreach.ts` after local migrations. It uses an isolated random fixture tenant, synthetic data and a simulated two-page feed. It never calls the sandbox and cleans up its own test tenant. Keep the local connection on loopback.
