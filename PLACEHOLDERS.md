# Placeholders and things Chase still needs to confirm

Nothing below is a client result. The site does not name clients, quote testimonials, or show before-and-after numbers. Do not add those until they are real, written by the customer, and approved.

## The public name (one place to change it)

Chase has not picked a single public name. The default prints **Mundhenke Company (MundhenkeCo)** in the footer and on the facts page, and **MundhenkeCo** in most other spots.

Edit only `site/src/data/brand.ts`:

- `legalName` is the long name.
- `shortName` is the short name.
- `publicName` is the combined form. If he picks one name, set `publicName` to that same string.
- `phone` stays empty until he approves a number. Empty means the footer and the schema omit it.
- `foundingDate` stays empty until he sets one. Empty means schema omits it.
- `extraProfiles` stays an empty list. Add a full https URL only when he wants that profile (Google Business Profile, Bing Places, Apple Maps, LinkedIn, Clutch) on the site. Empty entries are ignored.

Do not type the name into page files. Titles, the footer, schema, `llms.txt`, and the facts page read this file.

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

If either social account is wrong or unused, edit `sameAs` in `site/src/data/brand.ts`. Do not add other profiles until Chase approves the URL.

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

## Making the form deliver (Formspree)

Both forms post to one setting, `PUBLIC_FORM_ENDPOINT`. It must be an `https` URL. The old `/api/contact` server is not used.

Click-by-click for the free Formspree plan:

1. Go to https://formspree.io and create an account with chase@mundhenke.co.
2. Confirm Formspree’s email if they send one. Until that is done, submissions may not arrive.
3. Create one form named “MundhenkeCo leads”.
4. Copy the endpoint. It looks like `https://formspree.io/f/xxxxxxxx`.
5. In Vercel: Project → Settings → Environment Variables.
   - Name: `PUBLIC_FORM_ENDPOINT`
   - Value: that URL
   - Check Production and Preview
6. Redeploy. Astro copies the URL into the site at build time. Saving the variable alone does not update a deployment that already finished.
7. Submit a test from `/check`. The email should include `postcard_code`.

If the variable is missing, or Formspree rejects the post, the page does not say the request was received. It offers an email draft to chase@mundhenke.co.

Spam protection is a hidden honeypot field (`_gotcha`). Leave it empty. Do not add a captcha key.

The full deploy and GoDaddy steps are in `DOMAIN-SETUP.md`.

## Postcard codes

Print `https://mundhenke.co/check?c=CODE`

Recommended format: town, trade, and a number, capitals, hyphens only. 2 to 32 characters. Examples: `SPR-ROOF-01`, `DEC-HVAC-02`, `CHATHAM-ELEC-01`.

The site keeps the first code it sees in this browser. To test a second code, clear the site’s saved data for mundhenke.co, or use a private window.

`/check` is marked noindex and its canonical address is `/home-services`, so postcards do not create a second Google listing.

## Where the new site lives

The new site is the Astro project in `site/`. Vercel builds it from `vercel.json`. Replit is canceled and is not the host. The old React app is still in `artifacts/web` and is not what Vercel publishes.

This branch has not been merged. To put this branch on the domain before a merge, set Vercel’s production branch to `cursor/ai-search-visibility-545d`. Steps are in `DOMAIN-SETUP.md`.
