# Security and recovery

Apply migration 005 with the web app and workers stopped. The migration immediately replaces legacy chat link identifiers. Reissue customer links from the desk. Previous evaluator and operator sessions need to start again.

## Operator access

For a single administrator keep OPS_PASSWORD private and use a random password of at least 16 characters. For separate users, set OPS_USERS_JSON to a single-quoted JSON array of objects. Every object needs a unique name (letters, digits, underscore or hyphen), a role of admin or operator and a different random password (16–128 characters). Require at least one admin. Generate each password privately with a password manager. The existing sign-in field identifies the account by its unique password. Only admins can save brand rules. Both roles are trusted with chat content, revocation, exports and handoff. Configured accounts override OPS_PASSWORD. Configuration changes require a restart and invalidate previous cookies. No MFA or self-service account management is provided.

Production requires configured access and HTTPS. Localhost development without a configured account automatically opens a local session. Keep dev servers private. Sessions expire after 12 hours or one hour without authenticated requests. Dashboard polling counts as activity. Log out when leaving a shared machine. Signing out terminates that session in PostgreSQL. To revoke all sessions in an emergency, stop the web service, change operator credentials and restart. Avoid exposing request bodies, cookies, webhook query tokens or database URLs in infrastructure logs.

## Customer chat and evaluation

A signed link is a bearer credential for one chat for up to 24 hours. Use the broken-link icon in Inbox to invalidate all previously issued links for that conversation. Copy and send a fresh link privately. Revocation cannot retract already displayed content or completed actions. This pilot does not verify recipient identity with an OTP. The chat API returns the latest 200 messages. Full history stays in the database.

ENABLE_EVAL defaults to false. Enable only for judging and testing. Preserve the two required POST paths and body formats. A random 24-hour evaluator ID resolves only inside the evaluation namespace. Reopening an active evaluation for the same supplied key and NDR resumes the existing conversation. Starting a new session after expiry does not erase prior actions. Protect these IDs as bearer credentials too. A separate evaluator sandbox key is strongly recommended. The evaluator is isolated locally but the same TMS key still refers to the same upstream shipments. Use test shipments only. API slots are shared per upstream key across namespaces. Keep production secrets out of the evaluation payload.

## Limits and retention

Limits are shared across processes in PostgreSQL. Per 60-second window, evaluation permits 120 starts and 600 messages globally, 60 per evaluation thread. Customer chat permits 2,400 requests globally and 120 reads or 30 writes per chat. Operator login permits 8 attempts per source and 40 globally. Without TRUST_REAL_IP all clients share a single source. Enable it only behind a trusted proxy that replaces X-Real-IP and prevents direct access. JSON endpoints read at most 8 KiB with a 10-second read deadline. Also configure ingress request limits, connection timeouts and HTTPS. Application limits cannot prevent traffic from reaching the server.

The agent runs cleanup on startup and hourly. Use npm run security:cleanup for a manual sweep. Expired sessions and throttle counters are removed. Security events and AI usage metadata are kept for 30 days. Each sweep removes up to 30 evaluation tenants inactive for seven days, excluding pending or executing writes. It checks inactivity since the last successful evaluation lookup. Existing pre-upgrade tenants are intentionally preserved. Desk and archived shipment history require a separate retention decision. The security_events table holds event names, pseudonymous actors and timestamps. It is an operational log, not an immutable audit service.

Production HTML uses a per-response script nonce and prohibits framing. Inline styles remain allowed for chart rendering. AI receives filtered logistics keywords, with numbers, URLs, email tokens and common credential patterns removed first. This can lose meaning and is not a guarantee of anonymization. Keep AI_ENABLED=false for strictly local handling.

## Offline key rotation

Stop all processes using the database. Back up the database and the matching .env outside Git, preferably on encrypted storage. Verify the archive before changing secrets. Run only on a direct PostgreSQL connection with no competing writers. Keep .env.local and shell overrides from shadowing the intended settings.

- npm run security:rotate -- --backup-ready rotates the Relay secret only. It preserves the current upstream credential.
- npm run security:rotate -- --backup-ready --fresh-sandbox additionally requests a new sandbox tenant and archives the previous tenant in place. This cannot revoke the previous upstream API key. Contact the sandbox operator to invalidate it. Old conversations, opt-outs, brand rules and shipment history stay bound to their original tenant. No records are assigned to unrelated shipments. Reconfigure brand settings and any webhook after switching. Check the new sandbox data before enabling outreach.

The tool stages .env.rotation, locks affected tables, re-encrypts records, updates tenant and contact identifiers, marks old operator handoffs for review, invalidates sessions and verifies foreign keys before commit. Pending writes block archiving. The key marker lets the same command finish an interrupted file switch after a successful commit. Preserve .env.rotation and run the identical command again if interrupted. Never replace RELAY_SECRET alone. If recovery fails, restore the matching dump and environment file together in an isolated database before restarting. The dump and .env are sensitive. Keep any compromised backup offline and dispose of it securely after verification.
