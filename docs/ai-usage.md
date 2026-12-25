# AI usage log

## Module 1

Codex assisted with inspecting the pilot pack, mapping requirements, designing the application and generating the foundation, tests and documentation. The application itself makes no inference calls in this module.

Review the health response, simulated failure cases and live PostgreSQL behaviour before the walkthrough. Explain why a failed query returns 503 and why driver errors stay out of the browser. Record future model selection, limits, observed errors and human corrections here.

## Modules 2 and 3

Codex generated the sandbox adapter, persistence, rule engine, local classifier and verification scripts. Local testing found that sports questions containing relative dates could trigger scheduling. They now redirect before date extraction. Review confirmations, opt-out precedence and lost-response reconciliation in the walkthrough. The default intent model has a small reference set. Qwen is optional and requires a separate local download.

## Modules 4 and 5

Codex helped implement the React interfaces, signed chat links, operator handoff, API routes and browser tests. A live test showed that a serviceable PIN may belong to another city. A prefix check now rejects known mismatches across the ten pilot cities. The TMS still checks serviceability. This lookup cannot validate every Indian address.

## Module 6

Codex assisted with provider adapters, brand controls, analytics, replay and tests. The 300 labelled samples are development fixtures. In eight separate probes the local baseline asked for clarification on three indirect reschedule requests. Compare those cases under your own configured accounts. Record model, date and observed errors before claiming any improvement. A missing or invalid model response cannot authorize a write.

## Module 6.3

Codex helped implement request limits, operator roles, link revocation, evaluator isolation, response headers, privacy filtering, key rotation and defensive regression tests. Review the trust placed in the reverse proxy, the expiry of bearer links and the distinction between local isolation and upstream TMS access. Credential replacement must be completed on the operator's machine.

## Multilingual scheduling

Codex helped reproduce wrong-slot selections, test Hindi, Hinglish, Tamil, Romanized Tamil and English, and separate descriptions of a missed attempt from new instructions. Run `npm run check` for the conversation and mocked provider tests. Run `npm run benchmark` separately for the labelled local replay, including simulated silence. Neither measures accuracy on arbitrary natural language.

The server recognizes dates in Indian Standard Time and three delivery windows. It asks for clarification on conflicting choices, unsupported clock times and conditional requests. Test with a fresh internal test conversation. Try “நாளை காலை வேண்டாம், மாலை வேண்டும்”, then “நாளை வேண்டாம், நாளை மறுநாள் காலை வாருங்கள்” on a Thursday. Expect Friday evening, then Saturday morning. Check the proposed date and slot before confirming. Existing confirmed actions remain unchanged.

The optional schedule adviser receives only a language code, relative day numbers, slot names and clause signals. It can support a single stated preference among multiple candidates. The server checks that the selected slot, exclusions and day agree with the conversation. Provider errors, missing advice or disagreement lead to clarification. A separate affirmative reply is required before a reschedule. Existing provider limits still apply. Unfamiliar spelling, sarcasm, dialect, omitted punctuation and complex changes may require an operator. Use the team option when the proposed details are wrong.

## Pilot verification and documentation

Codex helped translate observed conversation failures into regression tests, prepare the isolated sandbox checks, batch first greetings, separate the original backlog from later events and write the reviewer guide. The developer ran the checks on Windows, deployed the changes and supplied terminal output, chat transcripts, Supabase results and the scheduled worker timing trace.

Two failures informed the implementation. First, a customer requesting evening delivery while excluding morning could receive a morning proposal. The parser now separates rejected options and asks for clarification when a preference cannot be grounded. Second, declining prepaid conversion could trigger an unrelated return proposal. Dedicated refusal checks now run before the broader action classifier. The [slot tests](../tests/slots.test.ts) and [judge tests](../tests/judge.test.ts) capture these cases.

No model determines the service-level measurements. They come from the recorded attempt, import and greeting times. See the [verification record](results.md) for sample sizes, the failed first address test and limits on interpreting the results.

## Module 13 · Reviewer access

Codex generated a synthetic demo, evaluator contract tests, multilingual correction tests, the data diagram and reviewer documentation. The demo uses the local engine with fixed inputs, a fixed clock and hosted inference disabled. Only example replies are selectable. The demo never invokes the shipment writer. The additional examples are development tests and do not measure hidden evaluation performance.

## Module 14 · Free chat

Codex extracted shared decision logic for the isolated browser demo, implemented the composer and trace, and wrote multilingual simulations in [sandbox tests](../tests/sandbox.test.ts). Free chat uses the local classifier without hosted inference. These tests are development examples. They cannot establish hidden evaluator accuracy.
