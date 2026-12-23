# Operations desk

Start Docker Desktop. In the configured project run npm ci, npm run db:migrate, npm run check and npm run dev. Use http://localhost:3000. Run npm run agent in a second terminal for chat creation and reminders, and npm run tms:poll in a third for ongoing ingestion. Opening the dashboard alone never sends messages. If the worker is stopped, open an uncontacted shipment and choose Start conversation for an individual chat.

## Demo

1. Filter by clicking a reason or a language. Open a shipment and choose Customer chat. The private link opens a new tab.
2. Propose a delivery slot in the customer tab. Choose No to test without changing the sandbox. Confirming an action writes to the TMS.
3. Choose Take over at the desk. Send an operator reply and answer in the customer tab. Messages update within a few seconds. Resume automation clears the prior proposal so a customer cannot accidentally confirm stale details.
4. Inspect the timeline. Export CSV includes only filtered rows and omits contact details and message bodies.

## Access and measurement

The desk accepts the configured TMS tenant only. Development on localhost works without a password. For npm start and public deployment, set a private OPS_PASSWORD of at least 16 characters and use HTTPS. A shared pilot password creates a separate ownership ID per browser session. Operator sessions expire after 12 hours. Another session can claim an idle manual chat after 15 minutes. This pilot still needs named operator accounts and durable rate limits before real customer use.

The desk checks for changes every 4.5 seconds and individual chats every 2.5 seconds when visible. Live refers to the database feed. The profile menu shows the last completed TMS scan. Run both workers continuously for production. A signed customer URL expires after 24 hours. Treat it as a secret. Operator replies are screened for common prohibited offers and links. Staff must still follow the no-promises policy.

Each row is one NDR. Period filters use failed attempt time. Language uses current chat language or the original preference before outreach. Unspecified preferences initially default to English. Contacted counts initialized chats. Resolved counts chats currently resolved after a verified TMS action, including returns. Rescue rate divides verified non-return actions by contacted cases. Median resolution is the elapsed time from opening to verified resolution. These measures track actions, not final deliveries.
