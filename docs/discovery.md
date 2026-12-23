# Dellivery NDR rescue pilot

## Who needs what?

A failed delivery creates a non-delivery report (NDR). About 18% of cash-on-delivery shipments fail on the first attempt. A 40-person desk in Gurugram calls customers from a spreadsheet, reaching about 35%, often after the courier has already initiated a return to origin (RTO). A return costs the brand ₹150–₹200 in freight.

Customers need to fix delivery details in their own language. Desk staff need an intervention queue and the ability to take over. Couriers need a single accurate instruction in the transport management system (TMS). Operations leadership needs evidence of actual deliveries and cost.

## Pilot scope

Contact eligible customers within 30 minutes of failure via web chat. Support English, Hindi, Hinglish and Tamil. Ask about language when uncertain. The pilot pack has 613 missing language preferences among 2,000 NDRs.

- Confirm a new slot from today through day three in IST, excluding Sundays. Validate again before writing.
- Collect building or house details, landmark and pincode. Check serviceability with the TMS. Preserve valid details through corrections.
- Offer prepaid conversion via the TMS. Confirm explicit refusals before RTO. Close abuse politely. Give silent customers one reminder and then route to the desk.
- Show the desk the conversation, owner, confirmed action and shipment timeline. Pause automation on takeover.

Exclude refund decisions, discounting, free delivery promises, payment collection, courier routing, real outbound calls and production WhatsApp onboarding.

## Four-week scorecard

Track unique shipments in matched pilot and comparison cohorts by brand, reason and attempt number. Compare equally mature windows. Confirm the client's historical denominator before comparing the 31% baseline.

| Measure           | Definition and target                                                                                 |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| RTO rate          | Returns divided by eligible pilot shipments, from 31% to below 24%                                    |
| Reattempt success | Delivered reattempts divided by completed reattempts, above 70%                                       |
| Resolution        | Median time from failure to verified disposition under two hours. Report unresolved volume separately |
| Outreach          | Share of eligible NDRs contacted within 30 minutes of failure, target 100%. Track replies separately  |
| Economics         | Attributable operating spend per verified rescued delivery. Explain costs above ₹10                   |

Show booked actions separately from deliveries. Without final delivery events, label outcomes pending and report cost per action only. Review duplicate writes, opt-outs and missed contacts daily.

## Risks and controls

Reconcile dropped events by polling. Reuse one persisted idempotency key after lost responses. Mask PII before inference and logging. Suppress contact immediately on opt-out. Escalate uncertainty or exhausted model quota. Validate on all 300 supplied cases plus unseen phrasing and interrupted writes.

Sources include the v1.1 client brief, kickoff transcript and pilot datasets. Targets are client goals, not measured results.
