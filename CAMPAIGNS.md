# Campaign import

The public site does not include real card lists. Upload those into the private Blob store after the preview is up. Fixture rows such as `Example Roofing Co.` and `MC-TEST-0001` exist only so a local run without `BLOB_READ_WRITE_TOKEN` can render a sample page.

## CSV

One row per card. The header must be:

`card_id,campaign,company,trade,city,state,website,query,ai_engine,check_date,result_status,mention_position,finding_front_line,finding_headline,batch`

- `card_id` looks like `MC-0001-64CX` (four letters or digits, a hyphen, four more).
- `result_status` is `not_mentioned` or `mentioned_not_first`.
- `mention_position` may be empty. Use a whole number only when the shop was mentioned but not first.
- `website` may be empty.
- The `campaign` column must match the campaign name you send, after it is turned into a slug (`2026-12-central-il-batch1`).

A new trade or town is a new CSV and a new campaign name. No code change.

Importing the same campaign name again replaces the card rows and keeps visit events, request events, the report / meeting / won marks, and whether the campaign has been marked mailed.

A campaign starts as not mailed. The dashboard says “Cards prepared (not mailed yet)” and each card shows Prepared until you press “Mark campaign as mailed.” That date is stored next to the campaign in Blob (`campaigns/<campaign>/mailed.json`) and is not cleared by a later import.

## From the dashboard

Sign in at `/dashboard/login`, then use Import a campaign. The form sends the session cookie and a CSRF field.

`Authorization: Bearer <password>` is not accepted. Nothing in the site called that path. It was only described in this file. A password in a header was a second login, and the old failure counter did not hold across serverless instances.

Do not put the password in the URL.

Without `BLOB_READ_WRITE_TOKEN`, the site keeps campaigns in memory and seeds the fake fixture campaign. Production and preview use the private Blob store. Failed sign-ins and failed import attempts are counted in that same Blob store when the token is set. The count uses a conditional Blob write so two instances do not share one stale number. That counter is not a substitute for the Firewall rate-limit rules. Those rules are required. The dashboard clicks are in `DOMAIN-SETUP.md`.

`DASHBOARD_PASSWORD` is a random string of at least 24 characters, set in Vercel, not in this repo. `DASHBOARD_SESSION_SECRET` is a second random string. Sign-in cannot create a session without it.
