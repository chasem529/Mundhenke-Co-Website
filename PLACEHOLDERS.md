# Placeholders and things Chase still needs to confirm

This branch adds one dated client check, for Chase to review on a preview deployment. It is not merged. Do not invent other client results, testimonials, or before-and-after numbers.

## The public name (one place to change it)

The business name is **MundhenkeCo**. That string is `publicName` and `shortName` in `site/src/data/brand.ts`. The header, titles, footer, schema `name`, FAQ, facts page, and `llms.txt` read it from there.

Edit only `site/src/data/brand.ts`:

- `shortName` and `publicName` are both **MundhenkeCo**. Schema `name` uses that string. Do not add `legalName` or `alternateName` to the schema. Schema `legalName` is the registered entity, and that name is not published.
- `phone` is `PUBLIC_PHONE_DISPLAY` in `site/src/data/brand.ts`: `217-720-3242`. The footer, facts page, privacy page, and `llms.txt` print that string. `tel:` links and schema `telephone` use `+1-` plus that same string.
- `foundingDate` stays empty until he sets one. Empty means schema omits it.
- `sameAs` lists only profiles that already exist (X and Instagram). Do not add Google Business Profile or Bing Places. This business is phone, email, and online only and does not qualify for those listings. Do not add placeholder URLs.

Do not type the name into page files. Titles, the footer, schema, `llms.txt`, and the facts page read this file.

## Not on the site, on purpose

| Item | Status |
| --- | --- |
| Client results, case studies, or “we improved X by Y%” | One dated check is drafted at `/results` for 2 Threads By Edmonds, using only the recorded Dec 8, Dec 15, Dec 30, and Jan 1 counts and screenshots. Preview only, until Chase says to publish. Do not invent other results. The old site had three example stories under “Real Outcomes.” They were not real clients, so they were not carried over. |
| Testimonials or reviews of MundhenkeCo | None. |
| Client or prospect names | 2 Threads By Edmonds is named on the draft case study. No other client or prospect names. The question “Is [your business] any good?” is a blank pattern, not a company. |
| Street address | Not published. Schema says Springfield, Illinois only. Add a street only if Chase wants it public. |
| Business phone number | Published as 217-720-3242. Schema telephone is +1-217-720-3242. The forms still collect the customer’s phone separately. |
| A measured “we reply in one day” promise | Not on the new site. The check is described as something Chase emails back. Confirm the timing he wants to promise before putting a number of hours on the page. |

## Third-party numbers (not our results)

The pages cite BrightLocal’s February 2026 survey (45% of US adults had asked an AI for a local business recommendation in the past year) and BrightLocal’s July 2026 survey (8% started their latest local search on an AI tool; 52% started on Google). The pages say these are industry surveys, not MundhenkeCo results. Re-check the sources before using them in an ad.

## Carried over from the previous site, not re-checked

- Email: `chase@mundhenke.co` (this was already on the live site).
- Phone: `217-720-3242` (`PUBLIC_PHONE_DISPLAY`). Chase approved this as the public number.
- X: `https://x.com/mundhenkeco`
- Instagram: `https://instagram.com/mundhenkeco`

If either social account is wrong or unused, edit `sameAs` in `site/src/data/brand.ts`. Do not add Google Business Profile or Bing Places.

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

## Making the form deliver

Both forms post to `/api/lead` on this site. The route emails the note through Resend. The old `/api/contact` server is not used. FormSubmit is not used, and Formspree is not used.

Set `RESEND_API_KEY` in the Vercel project for Production and Preview. The key stays on the server. It is not a `PUBLIC_` variable, so it is not copied into the page. Optional `LEAD_FROM_EMAIL` defaults to `MundhenkeCo <leads@mundhenke.co>`. Optional `LEAD_TO_EMAIL` defaults to `chase@mundhenke.co`. Full steps are in `DOMAIN-SETUP.md`.

The site builds without the key. Until the key is set, a submission does not say the note was received. The page shows an error and offers an email draft to chase@mundhenke.co. With JavaScript on, a confirmed send opens `/thanks`. A refusal stays on the form, keeps the answers, and turns the button back on. With JavaScript off, the browser posts to `/api/lead` and a successful send opens `/thanks`.

Spam protection is the hidden honeypot field (`_honey`). Leave it empty. If it is filled in, the route does not send email. The route also checks the email address, the required fields, and field lengths, and it pauses a network after 5 notes in 10 minutes. A clear failure shows an error and keeps the answers.

The full deploy and GoDaddy steps are in `DOMAIN-SETUP.md`.

## Postcard codes

Print `https://mundhenke.co/check?c=CODE`

Recommended format: town, trade, and a number, capitals, hyphens only. 2 to 32 characters. Examples: `SPR-ROOF-01`, `DEC-HVAC-02`, `CHATHAM-ELEC-01`.

The site keeps the first code it sees in this browser. To test a second code, clear the site’s saved data for mundhenke.co, or use a private window.

`/check` is marked noindex. Its canonical address is `/check`.

## Where the new site lives

The new site is the Astro project in `site/`. Vercel builds it from `vercel.json`. Replit is canceled and is not the host. The old React app, API server, mockup sandbox, and unused PNGs are on the `archive/legacy` branch. They are not in this branch, and they are not what Vercel publishes.

This branch has not been merged. To put this branch on the domain before a merge, set Vercel’s production branch to `cursor/ai-search-visibility-545d`. Steps are in `DOMAIN-SETUP.md`.
