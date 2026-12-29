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
- The file can be up to 4 MB (measured in UTF-8 bytes, so accented letters and emoji count as more than one) and hold up to 500 cards.
- `mentioned_not_first` with `mention_position` 1 is rejected. That is a first mention.

### Optional columns

Add any of these after the required ones. A CSV without them imports as before, and cards stored before they existed still render.

- `answer_text`: the dated answer the AI tool gave, as plain text. Quote the cell so line breaks survive. Blank lines separate paragraphs. Up to 6,000 characters after line endings are normalized and control characters are removed; a longer answer rejects the whole import with the row number (it is not cut). A row with `answer_text` must also have `check_date`, `query`, and `ai_engine` filled in; `ai_engine` is not defaulted to ChatGPT when there is an answer. On `/check`, an answer of up to 8 paragraphs and about 1,100 characters shows in full. A longer one shows the first paragraphs (about 900 characters, at most 6) and folds the rest under “Read the rest of the answer.” Without it the page shows no transcript.
- `check_mode`: how the check was run, for example `Temporary chat (no memory)`. Up to 120 characters. Shown next to the date.
- `businesses_named`: the businesses named in the answer, in order, separated by `|` (`Shop One|Shop Two|Shop Three`). Up to 10 names of 160 characters each. When the card is `mentioned_not_first`, the row that matches `company` (ignoring case and outer spaces) is highlighted. The import checks that the columns agree: a `not_mentioned` row may not list `company` in `businesses_named`, and when a `mentioned_not_first` row lists `company` and gives a `mention_position` inside the list, `company` must be at that position. With `businesses_named` but no `answer_text`, the page heading is “Who <ai_engine> Named” with the check date.

Put only what the AI tool actually returned in these columns. The page shows it as written.

### Trades

`trade` may be any of: roofing, hvac, electrical, remodeling, plumbing, landscaping, painting, pest control, concrete, garage doors, siding, dentist, veterinarian, auto body, chiropractor, tree service, eye doctor, pool builder, accountant, divorce lawyer, med spa, physical therapist, plastic surgeon, septic, flooring, foundation repair. Each one fills the greeting (“roofers”, “auto body shops”) and pre-selects the form’s type. Cards whose trade is on the postcard list (septic and flooring count as “Other home service”) keep the standard “Trade” form; the others (dentist, med spa, accountant, and so on) get the wider “Type of Business” list so the value can pre-select. Another value still imports; the greeting then says “companies” and the type is left for the visitor to choose.

A new trade or town is a new CSV and a new campaign name. No code change.

Importing the same campaign name again replaces the card rows and keeps visit events, request events, the report / meeting / won marks, and whether the campaign has been marked mailed.

A campaign starts as not mailed. The dashboard says “Cards prepared (not mailed yet)” and each card shows Prepared until you press “Mark campaign as mailed.” That date is stored next to the campaign in Blob (`campaigns/<campaign>/mailed.json`) and is not cleared by a later import.

## From the dashboard

Sign in at `/dashboard/login`, then use Import a campaign. The form sends the session cookie and a CSRF field.

`Authorization: Bearer <password>` is not accepted. Nothing in the site called that path. It was only described in this file. A password in a header was a second login, and the old failure counter did not hold across serverless instances.

Do not put the password in the URL.

## Keeping Preview data apart

Set `BLOB_PREFIX` (for example `preview-jan-2027`) on the Preview environment in Vercel. Campaigns, the card lookup and per-card files (`cards/<card_id>.json`), mailed dates, visit and request events, report / meeting / won marks, and the sign-in, import, scan, and form counters (`throttle/...`) are then read and written under `preview-jan-2027/` in the Blob store, so a test import or a failed sign-in on a preview deploy never touches Production data. The in-memory copy of each counter is keyed by the prefix too.

This fails closed:

- On Preview (`VERCEL_ENV=preview`) with the Blob token set, a missing or invalid `BLOB_PREFIX` makes every Blob read and write throw (“Preview requires a valid BLOB_PREFIX.”). Nothing falls back to Production paths.
- On Production (`VERCEL_ENV=production`), `BLOB_PREFIX` is ignored even if it is set by mistake. Paths stay exactly as they are (`campaigns/...`, `cards/...`, `events/...`, `status/...`, `throttle/...`).
- Elsewhere, a `BLOB_PREFIX` that is set but invalid throws (“Invalid BLOB_PREFIX.”) instead of being dropped.
- Only letters, digits, `/`, `_`, and `-` are allowed. `..`, `//`, and a first segment of `campaigns`, `events`, `status`, `throttle`, or `cards` are rejected.
- Without `BLOB_READ_WRITE_TOKEN` (a local run) nothing throws; data stays in memory.

Each import writes one small `cards/<card_id>.json` per card, so `/check` reads only that card. Re-importing a campaign deletes the files of cards that were dropped from it. Campaigns imported before those files existed are still found through `campaigns/lookup.json`, which every import keeps current.

Without `BLOB_READ_WRITE_TOKEN`, the site keeps campaigns in memory and seeds the fake fixture campaign. Production and preview use the private Blob store. Failed sign-ins and failed import attempts are counted in that same Blob store when the token is set. The count uses a conditional Blob write so two instances do not share one stale number. That counter is not a substitute for the Firewall rate-limit rules. Those rules are required. The dashboard clicks are in `DOMAIN-SETUP.md`.

`DASHBOARD_PASSWORD` is a random string of at least 24 characters, set in Vercel, not in this repo. `DASHBOARD_SESSION_SECRET` is a second random string. Sign-in cannot create a session without it.
