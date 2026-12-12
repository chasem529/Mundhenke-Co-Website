import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(siteRoot, "..");
const from = resolve(siteRoot, ".vercel/output");
const to = resolve(repoRoot, ".vercel/output");

await rm(to, { recursive: true, force: true });
await mkdir(resolve(repoRoot, ".vercel"), { recursive: true });
await cp(from, to, { recursive: true, verbatimSymlinks: true });
