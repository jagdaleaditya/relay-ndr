# Verification record

[Project home](../README.md) · [Reviewer instructions](evaluator.md) · [Architecture](../ARCHITECTURE.md)

The application revision under review is [882ace2](https://github.com/jagdaleaditya/relay-ndr/commit/882ace2). These are recorded test observations. The checks below can be repeated against a local checkout or a dedicated sandbox.

## The 30-minute contact goal

The deployed worker recorded **one greeting after 12 minutes 52.408 seconds** for one synthetic failure. The test created a fresh event in the sandbox and waited for scheduled processing. The timing script resumed the same test after an interruption. It read database timestamps rather than measuring how long the terminal was open.

| Milestone             | Time in UTC on 24 December 2026 | Elapsed since previous step |
| --------------------- | ------------------------------- | --------------------------: |
| Failed attempt        | 18:31:25.303                    |                           — |
| Imported into Relay   | 18:44:17.681                    |                   772.378 s |
| First in-app greeting | 18:44:17.711                    |                     0.030 s |

Most of the wait occurred before import. The result meets the goal for this event with 17 minutes 7.592 seconds remaining. The sample size is one. The timing cannot establish a sustained service level or prove customer receipt.

### Why the original dashboard showed 0%

All 2,000 original failures predated the tenant's first import. The first greeting occurred about 55 minutes after that import. All 2,000 received a late in-app greeting. For this cohort, the median before import was 3,565.52 minutes and the median from import to greeting was 85.82 minutes. These are separately calculated medians.

Insights retains the full history and separately reports attempts since the first import. The [read-only timing query](contact-timing.sql) groups active pilot tenants by their own launch dates. It excludes evaluator tenants. An operator-only or suppressed case may intentionally have no greeting.

## Automated checks

| Check                                                          | Evidence                                                                       | Scope                                                                                                      |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `npm run check`                                                | 155 tests passed across 11 files                                               | Formatting, lint, type checking and automated cases                                                        |
| `npm run build`                                                | Production build succeeded                                                     | Next.js compilation and route generation                                                                   |
| `npm run benchmark`                                            | 300 of 300 expected outcomes matched                                           | Developer-visible conversations with 21 simulated silent cases                                             |
| `node --env-file=.env --import tsx scripts/verify-outreach.ts` | 2,000 individual greetings verified in 2.258 seconds of local queue processing | Local PostgreSQL, synthetic contacts, concurrent replay, opt-out, restricted language and dashboard checks |
| `npm run test:write`                                           | Passed                                                                         | Simulated lost response, read failure and duplicate write attempts                                         |
| `npm run test:agent`                                           | Passed                                                                         | Concurrent reminder attempts followed by operator escalation                                               |
| `npm run test:security`                                        | Passed                                                                         | Isolation, throttling, link expiry and revocation, retention, rollback and rotation                        |

The replay uses a fixed clock and simulated PIN serviceability. The [scorer](../src/server/lab.ts) checks the expected action and applicable fields. It bypasses hosted inference. This is a regression dataset used during development. Accuracy on unseen cases remains unknown. The hosted lab displays a stored snapshot until refreshed. AI timeout and quota tests use mocked responses.

## Live checks

Run `npm run cloud:check -- https://relay-ndr-ashy.vercel.app` to verify the homepage, chat shell, database readiness, worker access control and evaluator input validation. Expected statuses in order are 200, 200, 200, 401, 400 and 400. The last three check rejection paths.

Separate evaluator exercises used fresh sandbox tenants. Hindi corrections and a conditional reply left the shipment unchanged until approval. Concurrent approvals produced one nonempty reply and the expected shipment state. Tamil, Romanized Tamil, Hinglish and English tests selected evening and respected a subsequent refusal. Other cases covered prepaid conversion, return, discount refusal, handoff and STOP.

The first address exercise failed to produce the expected proposal. A second run with a PIN independently verified as serviceable completed the address update and read back the new fields. The first failure's cause remains unresolved.

## Decisions still requiring pilot data

The business goals are a return rate below 24%, reattempt success above 70% and median resolution under two hours. Measuring them requires representative operations and downstream delivery outcomes. To assess the ₹10 cost-per-rescue threshold, enter actual period spend and compare with verified non-return actions. A prepaid request does not prove collection, and a scheduled attempt does not prove delivery.
