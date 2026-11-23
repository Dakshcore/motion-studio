import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import Link from "next/link";
import { blocks, groups } from "@/registry";
import { pruneQueue } from "./queue-actions";

// The site list is read from disk on every request, so a new site shows up without a restart.
export const dynamic = "force-dynamic";

type Site = { name: string; port: string | null; brief: string | null };

function readSites(): Site[] {
  const dir = path.join(process.cwd(), "..", "sites");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const root = path.join(dir, d.name);
      let port: string | null = null;
      let brief: string | null = null;
      try {
        const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
        port = /-p (\d+)/.exec(pkg.scripts?.dev ?? "")?.[1] ?? null;
      } catch {}
      try {
        const text = fs.readFileSync(path.join(root, "brief.md"), "utf8");
        brief = /^Sentence:[ \t]*(\S.*)$/m.exec(text)?.[1]?.trim() || null;
      } catch {}
      return { name: d.name, port, brief };
    });
}

type Job = { id: string; site: string; kind: string; state: string; queuedAt: string; startedAt: string | null; finishedAt: string | null; reason?: string };

/* The job queue, read through scripts/queue.mjs so lost jobs are marked and waiting ones start. */
function readQueue(): Job[] {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) return [];
  const root = path.join(process.cwd(), "..");
  const run = spawnSync(process.execPath, [path.join(root, "scripts", "queue.mjs"), "list"], { cwd: root, encoding: "utf8", windowsHide: true });
  try {
    const jobs = JSON.parse((run.stdout || "").trim().split("\n").pop() || "").jobs;
    return Array.isArray(jobs) ? jobs : [];
  } catch {
    return [];
  }
}
type Cost = { name: string; runs: { count: number }; aiTotal: number; extrasTotal: number; charged: number | null; currency: string | null; chargedUsd: number | null; margin: number | null; marginPct: number | null };

/* What each site cost against what it is charged, read through scripts/costs.mjs. */
function readCosts(): Cost[] {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) return [];
  const root = path.join(process.cwd(), "..");
  const run = spawnSync(process.execPath, [path.join(root, "scripts", "costs.mjs"), "--json"], { cwd: root, encoding: "utf8", windowsHide: true });
  try {
    const sites = JSON.parse((run.stdout || "").trim().split("\n").pop() || "").sites;
    return Array.isArray(sites) ? sites : [];
  } catch {
    return [];
  }
}
const usd = (n: number, d: number) => `$${n.toFixed(d)}`;
const clock = (iso: string | null) => (iso ? iso.slice(0, 16).replace("T", " ") : "");

const steps: Array<[string, string]> = [
  ["New client form", "Enter the client's details. It makes the site folder and writes brief.md."],
  ["npm run dev -w sites/client-name", "Run it. Claude Code builds the site from the brief."],
  ["npm run sync-blocks -- client-name", "Pull newer blocks from the studio into a site."],
  ["npx vercel", "From the site folder. The first deploy goes live; later ones are previews unless you add --prod."],
];

export default function Home() {
  const sites = readSites();
  const jobs = readQueue();
  const costs = readCosts();
  const waiting = jobs.filter((j) => j.state === "queued" || j.state === "running");
  const recent = jobs.filter((j) => j.state !== "queued" && j.state !== "running").slice(-5).reverse();

  return (
    <main className="px-5 pb-24 md:px-10">
      <header className="flex min-h-[62svh] flex-col justify-between pt-5 pb-12">
        <div className="flex items-baseline justify-between">
          <p className="label">Private / localhost only</p>
          <p className="label">
            {blocks.length} blocks / {sites.length} {sites.length === 1 ? "site" : "sites"}
          </p>
        </div>
        <h1 className="wide text-[clamp(3rem,12vw,12rem)] leading-[0.9] uppercase">
          Motion
          <br />
          studio
        </h1>
      </header>

      <section className="grid gap-x-10 border-t border-line py-14 md:grid-cols-12">
        <h2 className="label md:col-span-3">Blocks</h2>
        <div className="mt-6 md:col-span-9 md:mt-0">
          {groups.map((group) => (
            <div key={group} className="mb-10 last:mb-0">
              <p className="label mb-2 !text-accent">{group}</p>
              <ul>
                {blocks
                  .filter((b) => b.group === group)
                  .map((b) => (
                    <li key={b.slug} className="border-b border-line">
                      <Link
                        href={`/b/${b.slug}`}
                        className="group grid items-baseline gap-x-8 py-4 md:grid-cols-[16rem_1fr]"
                      >
                        <span className="wide text-[1.6rem] leading-tight transition-colors group-hover:text-accent">
                          {b.name}
                        </span>
                        <span className="text-[17px] leading-[1.45] text-muted">{b.summary}</span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-x-10 border-t border-line py-14 md:grid-cols-12" data-queue>
        <h2 className="label md:col-span-3">Job queue</h2>
        <div className="mt-6 md:col-span-9 md:mt-0">
          {waiting.length === 0 ? (
            <p className="text-[17px] leading-[1.45] text-muted">Nothing is running or waiting. Builds and fix passes run one at a time, in order.</p>
          ) : (
            <ol data-queue-active>
              {waiting.map((j, i) => (
                <li key={j.id} className="grid items-baseline gap-x-8 gap-y-1 border-b border-line py-3 md:grid-cols-[16rem_1fr_auto]" data-job-state={j.state}>
                  <span className="wide text-[1.3rem] leading-tight">{j.site}</span>
                  <span className="font-mono text-[13px] text-muted">
                    {j.kind} / {j.state === "running" ? `running since ${clock(j.startedAt)}` : `queued ${clock(j.queuedAt)}, place ${i + 1}`}
                  </span>
                  <Link href={`/review/${j.site}`} className="font-mono text-[13px] text-muted underline hover:text-ink">
                    review
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {recent.length ? (
            <ul className="mt-6" data-queue-recent>
              {recent.map((j) => (
                <li key={j.id} className="grid items-baseline gap-x-8 border-b border-line py-2 font-mono text-[13px] text-muted md:grid-cols-[16rem_1fr]">
                  <span>{j.site}</span>
                  <span>
                    {j.kind} / {j.state} {clock(j.finishedAt)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-4 font-mono text-[12px] text-muted">npm run build:stop stops the running job and cancels the queued ones. Times are UTC. Reload to update.</p>
          <form action={pruneQueue} className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-2" data-queue-prune>
            <button type="submit" className="border border-line px-3 py-1.5 font-mono text-[12px] hover:border-ink">
              Prune finished jobs
            </button>
            <span className="font-mono text-[12px] text-muted">
              {jobs.length - waiting.length} finished in the list. Removes old ones and jobs of deleted sites. Queued and running jobs stay.
            </span>
          </form>
        </div>
      </section>

      <section className="grid gap-x-10 border-t border-line py-14 md:grid-cols-12">
        <h2 className="label md:col-span-3">Sites</h2>
        <div className="mt-6 md:col-span-9 md:mt-0">
          <Link
            href="/new"
            className="mb-8 inline-block bg-accent px-6 py-3 font-mono text-[13px] tracking-[0.06em] text-ground uppercase"
          >
            New client
          </Link>
          {sites.length === 0 ? (
            <p className="max-w-[52ch] text-[17px] leading-[1.45] text-muted">
              No sites yet. Use the New client form to make the first one.
            </p>
          ) : (
            <ul>
              {sites.map((s) => (
                <li
                  key={s.name}
                  className="grid items-baseline gap-x-8 gap-y-1 border-b border-line py-4 md:grid-cols-[16rem_1fr_auto]"
                >
                  <span className="wide text-[1.6rem] leading-tight">{s.name}</span>
                  <span className="text-[17px] leading-[1.45] text-muted">{s.brief ?? "brief.md is not filled in yet."}</span>
                  <span className="font-mono text-[13px] text-muted">
                    <Link href={`/review/${s.name}`} className="mr-4 underline hover:text-ink">
                      review
                    </Link>
                    {s.port ? (
                      <a href={`http://localhost:${s.port}`} className="underline hover:text-ink">
                        localhost:{s.port}
                      </a>
                    ) : (
                      "no port"
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="grid gap-x-10 border-t border-line py-14 md:grid-cols-12">
        <h2 className="label md:col-span-3">Workflow</h2>
        <ol className="mt-6 md:col-span-9 md:mt-0">
          {steps.map(([cmd, note]) => (
            <li key={cmd} className="grid items-baseline gap-x-8 gap-y-1 border-b border-line py-4 md:grid-cols-[24rem_1fr]">
              <code className="font-mono text-[14px]">{cmd}</code>
              <span className="text-[17px] leading-[1.45] text-muted">{note}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-x-10 border-t border-line py-14 md:grid-cols-12" data-costs>
        <h2 className="label md:col-span-3">Costs</h2>
        <div className="mt-6 md:col-span-9 md:mt-0">
          {costs.length === 0 ? (
            <p className="text-[17px] leading-[1.45] text-muted">No sites yet.</p>
          ) : (
            <ul>
              {costs.map((c) => (
                <li key={c.name} className="grid items-baseline gap-x-6 gap-y-1 border-b border-line py-3 font-mono text-[13px] md:grid-cols-[16rem_5rem_1fr_1fr_1fr_1.4fr]">
                  <span className="wide font-sans text-[1.3rem] leading-tight">{c.name}</span>
                  <span className="text-muted">
                    {c.runs.count} {c.runs.count === 1 ? "run" : "runs"}
                  </span>
                  <span className="text-muted">AI {usd(c.aiTotal, 4)}</span>
                  <span className="text-muted">extras {usd(c.extrasTotal, 2)}</span>
                  <span className="text-muted">
                    charged {c.charged === null || c.chargedUsd === null ? "not set" : c.currency === "USD" ? usd(c.chargedUsd, 2) : `${c.charged.toFixed(2)} ${c.currency}`}
                  </span>
                  <span className="text-muted">
                    margin {c.margin === null ? "not set" : `${usd(c.margin, 2)}${c.marginPct === null ? "" : ` (${c.marginPct.toFixed(1)}%)`}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 font-mono text-[12px] text-muted">
            AI cost is the reported cost of each run, or the estimate for a run that reported none. Set a charge with: node scripts/costs.mjs name --charge 500
          </p>
        </div>
      </section>
    </main>
  );
}
