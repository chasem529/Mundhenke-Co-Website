# Put mundhenke.co on Vercel

Do these steps in order. You do not need to merge the pull request first. Do not change the domain until the Vercel project is deployed and you have looked at it.

The pull request is: https://github.com/chasem529/Mundhenke-Co-Website/pull/1
The branch is: `cursor/ai-search-visibility-545d`
The Vercel team name is: `mundhenke-co`

The old site was on Replit. This site does not use Replit. Leave the Replit account canceled.

## 1. Import the GitHub repo into Vercel

1. Open https://vercel.com and sign in.
2. Look at the top left. If the team name is not **mundhenke-co**, switch to that team before you create the project. A project created in the wrong team is harder to move.
3. Click **Add New**, then **Project**.
4. Choose **Import** next to the GitHub repo **chasem529/Mundhenke-Co-Website**. If GitHub asks permission, allow Vercel to see that repo.
5. Leave the framework as Other. The repo already has a `vercel.json` file that tells Vercel how to build. Leave the root directory as the top of the repo. Do not set it to `site`.
6. Do not merge to `main` until step 2 is done. Merging to `main` deploys to production. If `RESEND_API_KEY` is still unset, the live forms cannot send email.
7. Click **Deploy**. The first deploy builds the default branch, which is `main`. That is the old site. Do not point the domain at it yet.
8. Open the project, then **Settings**, then **Git**. Change **Production Branch** from `main` to `cursor/ai-search-visibility-545d`. Save. Vercel will deploy this branch. That is the new site, and it does not require merging the pull request.
9. Open **Deployments** and wait until the latest one says Ready. Click **Visit** and read the homepage. You should see “When someone asks ChatGPT who to hire, make sure it names you.” The name in the header is **MundhenkeCo**.

When you later merge the pull request, come back to **Settings > Git** and set **Production Branch** back to `main`.

## 2. Turn on lead email

Both forms post to `/api/lead` on this site. The route sends the email through Resend. The free check and the website note use the same route. Nothing here uses FormSubmit or Formspree.

The route reads `RESEND_API_KEY` on the server. It is not a public variable, and it is not written into the page. Until the key is set, the form does not pretend the note was sent. The page shows an error and an email link.

`LEAD_FROM_EMAIL` and `LEAD_TO_EMAIL` are optional.

- `LEAD_FROM_EMAIL` defaults to `MundhenkeCo <leads@mundhenke.co>`.
- `LEAD_TO_EMAIL` defaults to `chase@mundhenke.co`.

The domain already has Resend DNS (`resend._domainkey` and `send.mundhenke.co`). Leave those records in place. The from address has to be on a domain Resend will send for.

With JavaScript on, the page posts JSON to `/api/lead`. The button stays off while that request is open. `/thanks` opens only after the route confirms the send. A refusal or a network error keeps the answers on the page, turns the button back on, and shows an error with a mailto link to chase@mundhenke.co. With JavaScript off, the browser posts the form to `/api/lead`. On success the route answers 303 and the browser opens `/thanks`. A hidden `_honey` field is left blank. If that field is filled in, the route does not send email. The page also refuses to send when JavaScript is on and that field is filled in.

The route pauses one network after 5 notes in 10 minutes. That counter is not a substitute for the Firewall rule below.

A postcard visit stores the code in a hidden field named `postcard_code`. A card such as `https://mundhenke.co/check?c=SPR-ROOF-01` sends `SPR-ROOF-01`. Sending the free-check form with a card id still posts to `/api/check-event`, the same as before. The subject line on a check is `New /check request (code: SPR-ROOF-01): Business Name`. A website note uses the subject `New MundhenkeCo inquiry: Business Name`.

1. In Vercel, open the project **mundhenke-co-website**, then **Settings**, then **Environment Variables**.
2. Add `RESEND_API_KEY`. Value: the Resend API key. Check **Production** and **Preview**. Do not use a `PUBLIC_` name. Save.
3. Leave `LEAD_FROM_EMAIL` and `LEAD_TO_EMAIL` unset unless the mailbox should differ from the defaults above.
4. Open **Deployments**, then **⋯** on the deployment you will use, then **Redeploy**. The route reads the key on that deployment.
5. Open that deployment. Submit one form yourself. The message should arrive at **chase@mundhenke.co** from **MundhenkeCo <leads@mundhenke.co>**. A reply goes to the address typed in the form.
6. The footer still lists chase@mundhenke.co as the public contact address.

## 3. Add the domains in Vercel

1. Open the project, then **Settings**, then **Domains**.
2. Click **Add Existing**. Type `mundhenke.co`. Add it.
3. Add `www.mundhenke.co` as well.
4. When Vercel asks which one is primary, choose **mundhenke.co** and let www redirect to it. Postcards will print the address without www.
5. Leave this page open. It shows the DNS records for this project. Those values win over any example in this file. Write them down. You will see:
   - An **A** record for the bare domain (`@`). Vercel’s docs, checked December 2026, use an A record for the apex. Many projects show `76.76.21.21`. Newer projects can show a different address, such as `216.198.79.1`. Use the address on your Domains screen.
   - A **CNAME** for `www`. The target is specific to this project, shaped like `d1d4fc829fe7bc7c.vercel-dns-017.com`. Use the target on your Domains screen, not one from another project or an old blog.
6. Vercel does not serve custom domains over IPv6. If the Domains screen does not list an AAAA record, do not add one.

Do not change nameservers. Keep GoDaddy as the place that holds DNS. That keeps email records where they are.

## 4. Change the DNS at GoDaddy

1. Open https://www.godaddy.com and sign in.
2. Click **My Products**.
3. Find **mundhenke.co** and click **DNS**, or **Manage**, then **DNS** / **Manage DNS**.
4. In the records list, find the **A** record whose name is **@**. Its value is currently **34.111.179.208** (the old Replit address). Click the pencil / edit control.
5. Replace the value with the **A** record from your Vercel Domains screen. Save that record.
6. Find the record for **www**.
   - If it is a CNAME, edit the value to the **CNAME** target from your Vercel Domains screen.
   - If it is an A record, delete it and add a new record: Type **CNAME**, Name **www**, Value the Vercel target.
7. Delete the **TXT** record whose value starts with `replit-verify=`. That record only existed for Replit.
8. Delete any other **A** or **AAAA** record for **@** or **www** that is not the Vercel record you just saved. Vercel’s docs say a conflicting A, AAAA, or CNAME on the same name makes the domain show Invalid Configuration. Vercel does not use AAAA for the website.
9. Leave these records alone:
   - The **TXT** record that starts with `v=spf1` (that is email).
   - The **TXT** record that starts with `google-site-verification=` (that is Search Console).
   - Any **MX** records, if you see them (those are email).
10. Save. GoDaddy sometimes saves each row on its own. Confirm the list shows one A record for `@` and one CNAME for `www`.

## 5. Check that it worked

1. Go back to Vercel, **Settings**, **Domains**. Refresh. Each domain should change from a warning to **Valid Configuration**. This can take a few minutes. Vercel’s docs say DNS can take up to 24 hours, and sometimes as long as 48 hours. It is often much faster.
2. Open a private browser window. Go to https://mundhenke.co and https://www.mundhenke.co. Both should show the new site. www should jump to the address without www.
3. If Vercel still says Invalid Configuration after a few hours, compare the GoDaddy records to the Domains screen one character at a time. The usual mistake is a leftover A or AAAA record, or a CNAME copied from a different project.

## Optional: visit counts

The site does not load `/_vercel/insights/script.js`. That URL returned 404 on every page while Web Analytics was off. The official `@vercel/analytics` package requests the same URL, so adding it before the toggle is on would keep the 404. To turn counts on later: in the Vercel project open **Analytics**, enable **Web Analytics**, then add `@vercel/analytics` to the Astro layout. Do not paste the script tag by hand.

## Dashboard password

In Vercel, open the project, then **Settings**, then **Environment Variables**.

- Name: `DASHBOARD_PASSWORD`. Value: a random password from a password manager, at least 24 characters. Check **Production** and **Preview**. Do not put this value in the repo or in a URL.
- Name: `DASHBOARD_SESSION_SECRET`. Value: a different random string, at least 24 characters, same environments. Sign-in cannot create a session without it.

Save, then redeploy. The password is typed at `/dashboard/login`. It is not sent as an `Authorization` header.

Campaign lists are uploaded from the dashboard after you sign in. The CSV columns are in `CAMPAIGNS.md`.

## Firewall rate limits (required)

The Blob counter in the site is not enough on its own. Parallel guesses can still reach the function before a lock is stored. Add these rules in the dashboard. They are required, not optional.

A bot that has Chase’s OK can apply the same rules. Chase does not need to run a CLI.

1. Open the Vercel project **mundhenke-co-website**.
2. Open the **Firewall** tab.
3. Under custom rules, click **Add Rule** (the rules are drafts until you publish).
4. Add each rule below. For every rule set **Count by** (or the key) to **IP**, then click **Save**.
5. After all five are saved, click **Review Changes** or **Publish** so they go live. Start each rule’s exceeded action as **Log**. After you look at **Firewall** → **Traffic** and the matches look right, edit each rule and change the exceeded action to **Rate Limit** (429), then publish again.

Rule **Rate limit dashboard login**

- Condition: Request Path **Equals** `/api/dashboard/login`
- And: Method **Equals** `POST`
- Action: **Rate Limit**
- Requests: `10`
- Window: `300` seconds (5 minutes, if the control is a preset)
- When the limit is exceeded: **Log**, then later **Rate Limit**

Rule **Rate limit campaign import**

- Condition: Request Path **Equals** `/api/campaigns/import`
- And: Method **Equals** `POST`
- Action: **Rate Limit**
- Requests: `10`
- Window: `300` seconds
- When the limit is exceeded: **Log**, then later **Rate Limit**

Rule **Rate limit lead form**

- Condition: Request Path **Equals** `/api/lead`
- And: Method **Equals** `POST`
- Action: **Rate Limit**
- Requests: `10`
- Window: `600` seconds (10 minutes)
- When the limit is exceeded: **Log**, then later **Rate Limit**

The route also pauses a network after 5 notes in 10 minutes. Parallel guesses can still reach the function before that count is stored, so this Firewall rule is required.

Rule **Rate limit API**

- Condition: Request Path **Starts with** `/api`
- Action: **Rate Limit**
- Requests: `120`
- Window: `60` seconds (1 minute)
- When the limit is exceeded: **Log**, then later **Rate Limit**

Rule **Rate limit login page**

- Condition: Request Path **Equals** `/dashboard/login`
- Action: **Rate Limit**
- Requests: `30`
- Window: `300` seconds
- When the limit is exceeded: **Log**, then later **Rate Limit**

Vercel counts each region separately, so the real cap is about the limit times the number of regions.

## Postcard link

Print:

`https://mundhenke.co/check?c=CODE`

Replace `CODE` with the code for that card. Recommended shape: town, trade, and a number, in capitals, with hyphens. Example: `SPR-ROOF-01`. Details are in `PLACEHOLDERS.md`.
