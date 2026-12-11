# Placeholders and things Chase still needs to confirm

Nothing below is a client result. The site does not name clients, quote testimonials, or show before-and-after numbers. Do not add those until they are real, written by the customer, and approved.

## Not on the site, on purpose

| Item | Status |
| --- | --- |
| Client results, case studies, or “we improved X by Y%” | None. Do not invent them. The old site had three example stories under “Real Outcomes.” They were not real clients, so they were not carried over. |
| Testimonials or reviews of MundhenkeCo | None. |
| Client or prospect names | None. The question “Is [your business] any good?” is a blank pattern, not a company. |
| Street address | Not published. Schema says Springfield, Illinois only. Add a street only if Chase wants it public. |
| Business phone number | Not published. The forms collect the customer’s phone. Add Chase’s number in the footer and in the schema only when he wants it public. |
| A measured “we reply in one day” promise | Not on the new site. The check is described as something Chase emails back. Confirm the timing he wants to promise before putting a number of hours on the page. |

## Third-party numbers (not our results)

The pages cite BrightLocal’s February 2026 survey (45% of US adults had asked an AI for a local business recommendation in the past year) and BrightLocal’s July 2026 survey (8% started their latest local search on an AI tool; 52% started on Google). The pages say these are industry surveys, not MundhenkeCo results. Re-check the sources before using them in an ad.

## Carried over from the previous site, not re-checked

- Email: `chase@mundhenke.co` (this was already on the live site).
- X: `https://x.com/mundhenkeco`
- Instagram: `https://instagram.com/mundhenkeco`

If either social account is wrong or unused, remove it from `site/src/components/Footer.astro` and from `sameAs` in `site/src/data/site.ts`.

## Prices on the page

These match the service plan Chase confirmed:

- Free check: $0
- Audit: $495, credited toward setup if a plan starts within 14 days
- Starter: $750 setup + $500/month
- Growth: $1,500 setup + $1,000/month (marked “Most shops start here”)
- Authority: $2,500 setup + $1,800/month
- 3 months, then month to month, 30 days’ notice

Also printed, from the same plan, and worth a yes/no from Chase before ads run:

- Extra location $300/month, extra 20 questions $100/month, extra page $150
- Two months free if a year is paid up front

Website and dashboard work is “quoted per project.” No dollar range is shown, because the plan’s range was an estimate.

## Making the form actually deliver

Both forms (the free AI check and the website inquiry) post JSON to **one setting**:

`PUBLIC_FORM_ENDPOINT`

- If that setting is empty, the form posts to `/api/contact` on whatever domain the site is on.
- That path is the existing MundhenkeCo API. It saves the note and emails `chase@mundhenke.co` when the database and the Resend mail connection are working. The email subject is “Free AI visibility check” or “Website inquiry.”
- To use Formspree (or any inbox that accepts a JSON POST) instead, set `PUBLIC_FORM_ENDPOINT` to the full URL, for example `https://formspree.io/f/xxxxxxxx`, in the host’s environment **before the site is built**. The value is baked in at build time. It is not a secret. Do not put a private API key in it.
- On Vercel: Project → Settings → Environment Variables → `PUBLIC_FORM_ENDPOINT`, then redeploy.
- If the POST fails (preview sites, a missing database, a bad URL), the page does **not** say the request was received. It offers a button that opens an email to `chase@mundhenke.co` with the answers filled in.

What Chase needs for delivery on the current host (Replit, after this is merged and deployed):

1. The API service still running at `mundhenke.co/api`.
2. `DATABASE_URL` set, and the `contact_submissions` table present (same as today’s consultation form).
3. The Resend connection that already sends mail to `chase@mundhenke.co`.

What he needs if the site moves to Vercel and the Replit API is turned off:

1. Create a free form at [formspree.io](https://formspree.io) (or another form inbox).
2. Set `PUBLIC_FORM_ENDPOINT` to that form’s URL.
3. Rebuild. Send one test from the free-check form and confirm the email arrives.

## Where the new site lives

The new site is the Astro project in `site/`. The previous React pages are still in `artifacts/web/src` but are no longer what the deployment serves. `artifacts/web/.replit-artifact/artifact.toml` now builds `site/` and publishes `site/dist`.

Merging this branch is what would replace the live site on Replit. It has not been merged.
