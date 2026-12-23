# AI usage log

## Module 1

Codex assisted with inspecting the pilot pack, mapping requirements, designing the application and generating the foundation, tests and documentation. The application itself makes no inference calls in this module.

Review the health response, simulated failure cases and live PostgreSQL behaviour before the walkthrough. Explain why a failed query returns 503 and why driver errors stay out of the browser. Record future model selection, limits, observed errors and human corrections here.

## Modules 2 and 3

Codex generated the sandbox adapter, persistence, rule engine, local classifier and verification scripts. Local testing found that sports questions containing relative dates could trigger scheduling. They now redirect before date extraction. Review confirmations, opt-out precedence and lost-response reconciliation in the walkthrough. The default intent model has a small reference set. Qwen is optional and requires a separate local download.

## Modules 4 and 5

Codex helped implement the React interfaces, signed chat links, operator handoff, API routes and browser tests. A live test showed that a serviceable PIN may belong to another city. A prefix check now rejects known mismatches across the ten pilot cities. The TMS still checks serviceability. This lookup cannot validate every Indian address.
