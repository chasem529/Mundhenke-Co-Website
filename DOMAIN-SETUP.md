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
6. Before you click Deploy, open **Environment Variables** and add the Formspree address if you already have it (step 2 below). You can also add it right after the first deploy and redeploy.
7. Click **Deploy**. The first deploy builds the default branch, which is `main`. That is the old site. Do not point the domain at it yet.
8. Open the project, then **Settings**, then **Git**. Change **Production Branch** from `main` to `cursor/ai-search-visibility-545d`. Save. Vercel will deploy this branch. That is the new site, and it does not require merging the pull request.
9. Open **Deployments** and wait until the latest one says Ready. Click **Visit** and read the homepage. You should see “I help contractors get named when someone asks ChatGPT who to hire.”

When you later merge the pull request, come back to **Settings > Git** and set **Production Branch** back to `main`.

## 2. Create the Formspree form and paste its URL

The forms do not send anywhere until this is done. The site will offer an email draft instead, and it will say the form is not connected.

1. Open https://formspree.io and create a free account. Use **chase@mundhenke.co** so the leads come to you.
2. Confirm the Formspree email if they send one. A new form often will not deliver until that is confirmed.
3. Create a new form. Name it **MundhenkeCo leads**. One form receives both the free AI check and the website inquiry.
4. Copy the form URL. It looks like `https://formspree.io/f/xxxxxxxx`.
5. In Vercel, open the project, then **Settings**, then **Environment Variables**.
6. Name: `PUBLIC_FORM_ENDPOINT`
   Value: the Formspree URL, including `https://`
   Environments: check **Production** and **Preview**.
7. Save. Then open **Deployments**, open the **⋯** menu on the latest production deployment, and click **Redeploy**. The address is copied into the site at build time, so a redeploy is required. Do not put a password or a private key in this variable. The form URL is public by design.
8. After the redeploy, open the site, fill in the free check with a test business, and submit. Formspree should email chase@mundhenke.co. The email includes a line named `postcard_code`. A normal visit shows `none`. A postcard visit shows the code, for example `SPR-ROOF-01`.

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

In the Vercel project, open **Analytics** and enable **Web Analytics**. It does not need a key. The site already includes Vercel’s analytics script. Until you turn it on, that script does nothing harmful.

## Postcard link

Print:

`https://mundhenke.co/check?c=CODE`

Replace `CODE` with the code for that card. Recommended shape: town, trade, and a number, in capitals, with hyphens. Example: `SPR-ROOF-01`. Details are in `PLACEHOLDERS.md`.
