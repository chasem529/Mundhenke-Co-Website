# Mundhenke Company

The public site is the Astro app in `site/`. Vercel builds it from `vercel.json`.

The old React app, API server, mockup sandbox, and `lib/` packages are on the `archive/legacy` branch. They are not in this branch.

## Run & Operate

- `pnpm --filter @workspace/site dev` — local site
- `pnpm --filter @workspace/site build` — production build
- `pnpm --filter @workspace/site check` — `astro check`

## Stack

- pnpm workspaces, Node.js 22, TypeScript 5.9
- Site: Astro, deployed on Vercel
- Campaign storage: Vercel Blob, when `BLOB_READ_WRITE_TOKEN` is set

## Where things live

- `site/` — the public Astro site
- `vercel.json` — install and build commands Vercel uses
- `archive/legacy` — the old React app, API server, and mockup sandbox

## Architecture decisions

_Populate as you build — non-obvious choices a reader couldn't infer from the code (3-5 bullets)._

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
