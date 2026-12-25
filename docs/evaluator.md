# Review Relay without an operator password

[Project home](../README.md) · [Verification record](results.md) · [Sandbox API documentation](https://d2fx6o52qv8n2b.cloudfront.net/)

Use a dedicated Dellivery sandbox tenant and an open air waybill (AWB) belonging to that tenant. Choose a customer-unreachable failure for the example. The operator sign-in page protects the desk. The evaluator uses a separate session.

## Two-request walkthrough

The hosted origin is `https://relay-ndr-ashy.vercel.app`. Send JSON with `Content-Type: application/json`. Keep the sandbox key and returned ID private. All identifiers below are placeholders.

**1. Start the conversation**

`POST /api/eval/conversations`

```json
{
  "awb": "<OPEN_SANDBOX_AWB>",
  "tms_api_key": "<YOUR_SANDBOX_KEY>"
}
```

Illustrative response for an English-language shipment with a missed delivery

```json
{
  "conversation_id": "<SESSION_UUID>",
  "messages": [
    { "text": "Dellivery · Demo — We missed you. When can we try again?" }
  ]
}
```

**2. Send a customer reply**

`POST /api/eval/conversations/{conversation_id}/messages`

Replace the entire path parameter with the returned ID. Send one turn at a time.

```json
{
  "text": "kal subah nahi, shaam ko bhejna"
}
```

When tomorrow is eligible, expect an evening proposal with a date and a request for consent. If tomorrow is Sunday, choose another eligible date. The response is a JSON object with a `messages` array. Each message has a `text` field.

Send `{"text":"no"}` to decline without booking. Sending an affirmative reply to a valid pending proposal can change the sandbox shipment. STOP immediately records an opt-out. It is not a reset command.

## Reproducible checks

| Input or event                  | Expected behaviour                                                       |
| ------------------------------- | ------------------------------------------------------------------------ |
| कल सुबह नहीं, शाम को आना          | Propose tomorrow evening when allowed.                                   |
| நாளை காலை வேண்டாம், மாலை வேண்டும்   | Propose evening when allowed.                                            |
| Tomorrow morning or evening     | Ask for one choice.                                                      |
| Yes, but what if I am not home? | Explain the risk and leave the shipment unchanged.                       |
| I don't want to cancel          | Do not propose a return.                                                 |
| online pay nahi karna           | Keep the current payment method.                                         |
| Request a discount              | Decline the promise.                                                     |
| Talk to team                    | Hand off. Subsequent ordinary messages do not trigger automated replies. |
| STOP, then another message      | Return an empty message list and suppress further contact.               |

Use independent shipments for terminal actions. A repeated start can resume the same chat. A session ID expires after 24 hours and acts as a bearer credential. Starting again can issue a fresh session for the existing chat. A closed, suppressed or operator-managed conversation may return `{"messages":[]}`.

## Troubleshooting

| HTTP status | Meaning                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------- |
| 200         | Request handled. Check the returned messages and actual TMS state for the outcome.       |
| 400         | Malformed or missing input. Message text must contain 1–1,500 characters after trimming. |
| 401         | Upstream sandbox rejected the tenant credential.                                         |
| 404         | Evaluation disabled, unknown shipment or missing/expired conversation.                   |
| 413         | Request exceeds the 8,192-byte body limit.                                               |
| 429         | Request limit reached. Allow the limit window to reset.                                  |
| 503         | Temporary upstream or storage problem. Check service health before retrying.             |

For local testing, set `ENABLE_EVAL=true` in the private local environment before starting the server. After sync, run `npm run test:api` against localhost port 3000. This stores a conversation and declines the proposal. Disable evaluator routes outside the review window.

## Interface reference

The [interactive demo](https://relay-ndr-ashy.vercel.app/demo) uses no credentials. The two POST routes above are for live sandbox evaluation. The first accepts `awb` and `tms_api_key` and returns `conversation_id` and `messages`. The second takes `text` and returns `messages`. Each message contains `text`. An empty list can represent a deliberately silent response.

Relay uses the following shipment actions from the [sandbox API](https://d2fx6o52qv8n2b.cloudfront.net/). The [writer](../src/server/tms/actions.ts) appends the exact action name to `POST /v1/shipments/{awb}/` and supplies an `Idempotency-Key`.

| Action name    | Request fields                         | Check                                                   |
| -------------- | -------------------------------------- | ------------------------------------------------------- |
| `reattempt`    | `date`, `slot`                         | Confirm the permitted date and slot                     |
| `address`      | `line1`, `landmark`, `city`, `pincode` | Check PIN serviceability and read back the correction   |
| `payment-mode` | `mode` set to `prepaid`                | Distinguish a requested conversion from settled payment |
| `rto`          | `reason`                               | Confirm refusal before requesting return                |
| `opt-out`      | Empty object                           | Stop contact and retain local suppression               |

Reads use `GET /v1/ndr`, `GET /v1/shipments/{awb}` and `GET /v1/pincodes/{pincode}`. Webhook registration uses `POST /v1/webhooks`. Relay receives notifications at `POST /api/webhooks/tms`.

Run `npm run check` to exercise [the route boundary and action names](../tests/reviewer.test.ts) with mocked evaluator services. Run `npm run cloud:check -- https://relay-ndr-ashy.vercel.app` after deployment to check anonymous access, database readiness and rejected requests. For a successful write, use a disposable sandbox shipment and follow the walkthrough above.

## Try your own messages

Open **Free chat** on [/demo](https://relay-ndr-ashy.vercel.app/demo). Select the reply language first. Try a correction followed by a conditional question. Inspect the decision trace before accepting. A confirmed action is a preview. Reset after a terminal action or to switch scenarios.

| Input                                | What to check                                                   |
| ------------------------------------ | --------------------------------------------------------------- |
| `कल सुबह नहीं, शाम को आना`             | Evening on 25 December, pending approval                        |
| `நாளை காலை வேண்டாம், மாலை வேண்டும்`      | Evening with a Tamil confirmation prompt when Tamil is selected |
| `kal subah nahi, shaam ko aana`      | No morning proposal                                             |
| `Sunday morning`                     | No booking                                                      |
| `Pay online` then `Talk to a person` | Simulated handoff interrupts the pending conversion             |
| `STOP`                               | Ends the simulated chat                                         |

Use fictional details. Only the fixture PIN 400069 passes the local check. Each message can contain up to 400 UTF-16 code units, with 20 turns per chat. Hosted AI, live PIN checks, real operator handoff and persistent shipment updates are outside this browser demo.
