# Placeholders and things Chase still needs to confirm

Nothing below is a client result. The site does not name clients, quote testimonials, or show before-and-after numbers. Do not add those until they are real, written by the customer, and approved.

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
| Client results, case studies, or “we improved X by Y%” | None. Do not invent them. The old site had three example stories under “Real Outcomes.” They were not real clients, so they were not carried over. |
| Testimonials or reviews of MundhenkeCo | None. |
| Client or prospect names | None. The question “Is [your business] any good?” is a blank pattern, not a company. |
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

## Making the form deliver (FormSubmit)

Both forms post to FormSubmit. The old `/api/contact` server is not used, and Formspree is not used.

The form action uses `PUBLIC_FORMSUBMIT_ID`. That value may be an email address or FormSubmit’s random alias. The code accepts both. FormSubmit only sends the activation email after a real submission, so the first value has to be `chase@mundhenke.co`. Submit once, click the activation link, then replace the variable with the alias and redeploy. Do that before merging to `main`, because merging deploys to production. If the variable is unset, the form does not post. Full steps are in `DOMAIN-SETUP.md`. Leave `formSubmitId` in `site/src/data/brand.ts` empty.

If the variable is not set, the page does not say the note was received. It offers an email draft to chase@mundhenke.co. With JavaScript off, an unconnected form does not post back to the page. A configured form with JavaScript on posts the fields to `https://formsubmit.co/ajax/<id>` with `keepalive`. The body is form data, not JSON, so the browser does not send a preflight. A confirmed send opens `/thanks` on this site immediately. If FormSubmit has not answered in about 3 seconds, the page still opens `/thanks` and does not offer a second send. A refusal, a non-JSON page, or a network error within those 3 seconds stays on the form and offers another send. With JavaScript off, the browser posts to `https://formsubmit.co/<id>` and FormSubmit opens `/thanks`. `_captcha` is `false`, so neither path shows FormSubmit’s captcha page.

Spam protection is the hidden honeypot field (`_honey`). Leave it empty. If JavaScript is on and the field is filled in, the page does not send the form. If JavaScript is off and the field is filled in, FormSubmit drops the submission. `_template` is `table`. The captcha is off so visitors are not sent to FormSubmit’s interstitial page. FormSubmit says forms with the captcha off can be limited when it filters bots. A clear failure shows an error and keeps the answers.

The full deploy and GoDaddy steps are in `DOMAIN-SETUP.md`.

## Postcard codes

Print `https://mundhenke.co/check?c=CODE`

Recommended format: town, trade, and a number, capitals, hyphens only. 2 to 32 characters. Examples: `SPR-ROOF-01`, `DEC-HVAC-02`, `CHATHAM-ELEC-01`.

The site keeps the first code it sees in this browser. To test a second code, clear the site’s saved data for mundhenke.co, or use a private window.

`/check` is marked noindex. Its canonical address is `/check`.

## Where the new site lives

The new site is the Astro project in `site/`. Vercel builds it from `vercel.json`. Replit is canceled and is not the host. The old React app, API server, mockup sandbox, and unused PNGs are on the `archive/legacy` branch. They are not in this branch, and they are not what Vercel publishes.

This branch has not been merged. To put this branch on the domain before a merge, set Vercel’s production branch to `cursor/ai-search-visibility-545d`. Steps are in `DOMAIN-SETUP.md`.
