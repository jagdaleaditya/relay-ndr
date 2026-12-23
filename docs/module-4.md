# Customer chat

Run npm ci and npm run dev from a configured Module 3 checkout. Run npm run chat:link in a second terminal for a private customer URL. Optionally pass a specific open AWB after two hyphens. Treat the whole link as private. It expires after 24 hours. The fragment is sent in a POST body to keep credentials out of URL logs. The route never accepts a caller-supplied tenant.

The web chat checks for replies every 2.5 seconds while visible. Free text and buttons share the confirmation engine. New messages include the last seen message number to guard against stale submissions. Test a proposed time, reject it, then try an invalid PIN. Confirming an action changes the sandbox shipment. STOP suppresses future messages.
