// What each client costs to make, against what the owner charges them.
//   node scripts/costs.mjs                       a table of every site
//   node scripts/costs.mjs <name>                one site, run by run
//   node scripts/costs.mjs <name> --charge <amount> [--currency <CODE>] [--rate <usd per 1 unit>]
//       record what the client is charged. USD is the default (rate 1).
//       Any other currency needs --rate. No rate is ever guessed or looked up.
//   node scripts/costs.mjs <name> --add-extra "<label>" <usd>    a cost that is not AI (domain, stock footage)
//   node scripts/costs.mjs <name> --remove-extra <id>
//   node scripts/costs.mjs --alerts             list alerts (a site's AI cost over its charge, a spend ceiling reached); exit 1 if any
//   add --json to print one JSON object instead of text.
// Ceilings across all sites: "spend": { "weeklyUsd", "monthlyUsd" } in studio/build-config.json (0 = none). The runner refuses a new AI run past one.
//
// Data is in studio/clients.json (COSTS_FILE overrides the path, for tests).
// An AI run costs `cost` when the agent reported it (costReported), else `costEstimated`, else 0.
// Exit 1 means it refused: see "error".
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJson, root, siteDir, validName, writeJson } from "./lib.mjs";
import { history } from "./review-lib.mjs";

export const clientsFile = () => process.env.COSTS_FILE || path.join(root, "studio", "clients.json");

const num = (v) => typeof v === "number" && Number.isFinite(v);
const readClients = () => {
  const all = readJson(clientsFile(), {});
  return all && typeof all === "object" && !Array.isArray(all) ? all : {};
};

/** The cost of one run: { usd, source } where source is "reported" or "estimated". */
function runCost(run) {
  if (run.costReported === true && num(run.cost)) return { usd: run.cost, source: "reported" };
  return { usd: num(run.costEstimated) ? run.costEstimated : 0, source: "estimated" };
}

/**
 * The costs of one site. `options.runs` replaces the site's run history and `options.record`
 * replaces its entry in clients.json (both for tests).
 */
export function clientCosts(name, options = {}) {
  const runs = Array.isArray(options.runs) ? options.runs : history(name);
  const record = "record" in options ? options.record : readClients()[name];
  const rec = record && typeof record === "object" ? record : {};
  const extras = Array.isArray(rec.extras) ? rec.extras : [];
  const detail = runs.map((r) => {
    const { usd, source } = runCost(r);
    return { kind: r.look === true ? "look" : (r.kind ?? "build"), finished: r.finished ?? null, state: r.state ?? null, cost: usd, source };
  });
  const aiReported = detail.filter((r) => r.source === "reported").reduce((s, r) => s + r.cost, 0);
  const aiEstimated = detail.filter((r) => r.source === "estimated").reduce((s, r) => s + r.cost, 0);
  const aiTotal = aiReported + aiEstimated;
  const extrasTotal = extras.reduce((s, e) => s + (num(e.usd) ? e.usd : 0), 0);
  const spent = aiTotal + extrasTotal;
  const charged = num(rec.charged) ? rec.charged : null;
  const usdPerUnit = num(rec.usdPerUnit) ? rec.usdPerUnit : 1;
  const chargedUsd = charged === null ? null : charged * usdPerUnit;
  const margin = chargedUsd === null ? null : chargedUsd - spent;
  const marginPct = chargedUsd === null || chargedUsd === 0 ? null : (margin / chargedUsd) * 100;
  const byKind = {};
  for (const r of detail) byKind[r.kind] = (byKind[r.kind] ?? 0) + 1;
  return {
    name,
    runs: { count: detail.length, byKind },
    runList: detail,
    aiReported,
    aiEstimated,
    aiTotal,
    extras,
    extrasTotal,
    spent,
    charged,
    currency: charged === null ? null : (rec.currency ?? "USD"),
    usdPerUnit: charged === null ? null : usdPerUnit,
    chargedUsd,
    margin,
    marginPct,
    // The AI cost alone is above what the client pays: worth an alert.
    overCharge: chargedUsd !== null && aiTotal > chargedUsd,
    updated: rec.updated ?? null,
  };
}

/** The "spend" key of studio/build-config.json: ceilings in USD across every site. 0 or missing means none. */
export function spendLimits() {
  const file = readJson(path.join(root, "studio", "build-config.json"), {})?.spend ?? {};
  const lim = (v) => (num(v) && v > 0 ? v : 0);
  return { weeklyUsd: lim(file.weeklyUsd), monthlyUsd: lim(file.monthlyUsd) };
}

/** AI spend of every site over the last `days` days, from each run's finish time. */
export function spendSince(days, at = Date.now(), sites = null) {
  const from = at - days * 24 * 60 * 60 * 1000;
  let total = 0;
  for (const name of sites ?? siteNames()) {
    for (const r of clientCosts(name).runList) if (r.finished && Date.parse(r.finished) >= from) total += r.cost;
  }
  return total;
}

/** Whether a new AI run may start: false with a reason once a weekly or monthly ceiling is reached. */
export function spendGuard(at = Date.now(), sites = null) {
  const lim = spendLimits();
  const week = spendSince(7, at, sites);
  const month = spendSince(30, at, sites);
  if (lim.weeklyUsd && week >= lim.weeklyUsd) return { ok: false, reason: `The weekly AI spend ceiling is reached ($${week.toFixed(2)} of $${lim.weeklyUsd}). Raise "spend.weeklyUsd" in studio/build-config.json to go on.`, week, month };
  if (lim.monthlyUsd && month >= lim.monthlyUsd) return { ok: false, reason: `The monthly AI spend ceiling is reached ($${month.toFixed(2)} of $${lim.monthlyUsd}). Raise "spend.monthlyUsd" in studio/build-config.json to go on.`, week, month };
  return { ok: true, reason: "", week, month };
}

/** Alerts across every site: a site whose AI cost passed its charge, and a ceiling that is reached. */
export function costAlerts() {
  const out = [];
  for (const c of allCosts().sites) if (c.overCharge) out.push(`${c.name}: AI cost ${usd(c.aiTotal)} is above the ${usd(c.chargedUsd, 2)} charged`);
  const g = spendGuard();
  if (!g.ok) out.push(g.reason);
  return out;
}

const sitesRoot = () => path.join(root, "sites");
function siteNames() {
  if (!fs.existsSync(sitesRoot())) return [];
  return fs
    .readdirSync(sitesRoot(), { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(sitesRoot(), d.name, "package.json")))
    .map((d) => d.name)
    .sort();
}

/** Every site in sites/ (folders with a package.json). */
export function allCosts() {
  return { ok: true, sites: siteNames().map((n) => clientCosts(n)) };
}

// ---------------------------------------------------------------- command line

const usd = (n, d = 4) => (n === null ? "not set" : `$${n.toFixed(d)}`);
const pct = (n) => (n === null ? "n/a" : `${n.toFixed(1)}%`);
const chargeText = (c) => (c.charged === null ? "not set" : c.currency === "USD" ? usd(c.chargedUsd, 2) : `${c.charged.toFixed(2)} ${c.currency} (${usd(c.chargedUsd, 2)})`);
const pad = (s, n) => String(s).padEnd(n);

function table(sites) {
  const rows = [["site", "runs", "ai cost", "extras", "charged", "margin"]];
  for (const c of sites) rows.push([c.name, String(c.runs.count), usd(c.aiTotal), usd(c.extrasTotal, 2), chargeText(c), c.margin === null ? "not set" : `${usd(c.margin, 2)} (${pct(c.marginPct)})`]);
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  return rows.map((r) => r.map((cell, i) => pad(cell, w[i])).join("  ").trimEnd()).join("\n");
}

function detailText(c) {
  const lines = [`${c.name}`, ""];
  if (!c.runList.length) lines.push("No runs recorded.");
  for (const r of c.runList) lines.push(`  ${pad(r.kind, 6)} ${pad((r.finished ?? "unknown").slice(0, 16).replace("T", " "), 17)} ${pad(r.state ?? "?", 10)} ${usd(r.cost)} ${r.source}`);
  const kinds = Object.entries(c.runs.byKind).map(([k, n]) => `${n} ${k}`).join(", ");
  lines.push("", `Runs: ${c.runs.count}${kinds ? ` (${kinds})` : ""}`);
  lines.push(`AI cost: ${usd(c.aiTotal)} (reported ${usd(c.aiReported)}, estimated ${usd(c.aiEstimated)})`);
  lines.push(`Extras: ${usd(c.extrasTotal, 2)}`);
  for (const e of c.extras) lines.push(`  ${e.id}  ${e.label}  ${usd(e.usd, 2)}`);
  lines.push(`Spent: ${usd(c.spent)}`);
  lines.push(`Charged: ${chargeText(c)}`);
  lines.push(c.margin === null ? "Margin: not set" : `Margin: ${usd(c.margin, 2)} (${pct(c.marginPct)})`);
  return lines.join("\n");
}

function flagValue(args, flag) {
  const i = args.indexOf(flag);
  return i === -1 ? undefined : (args[i + 1] ?? "");
}

function main(argv) {
  const json = argv.includes("--json");
  const args = argv.filter((a) => a !== "--json");
  const done = (o, text) => {
    console.log(json ? JSON.stringify(o) : text);
    process.exit(0);
  };
  const refuse = (error) => {
    console.log(json ? JSON.stringify({ ok: false, error }) : error);
    process.exit(1);
  };

  if (args[0] === "--alerts") {
    const alerts = costAlerts();
    console.log(json ? JSON.stringify({ ok: alerts.length === 0, alerts }) : alerts.length ? alerts.map((a) => `ALERT  ${a}`).join("\n") : "No cost alerts.");
    process.exit(alerts.length ? 1 : 0);
  }
  if (!args.length) {
    const o = { ...allCosts(), alerts: costAlerts() };
    return done(o, (o.sites.length ? table(o.sites) : "No sites yet.") + o.alerts.map((a) => `\nALERT  ${a}`).join(""));
  }
  const name = args[0];
  if (!validName(name) || !fs.existsSync(path.join(siteDir(name), "package.json"))) return refuse("That site does not exist.");
  const rest = args.slice(1);
  const known = ["--charge", "--currency", "--rate", "--add-extra", "--remove-extra"];
  const bad = rest.find((a) => a.startsWith("--") && !known.includes(a));
  if (bad) return refuse(`Unknown option ${bad}.`);

  const wantCharge = rest.includes("--charge");
  const wantAdd = rest.includes("--add-extra");
  const wantRemove = rest.includes("--remove-extra");
  if (!wantCharge && (rest.includes("--currency") || rest.includes("--rate"))) return refuse("--currency and --rate go with --charge.");
  if ([wantCharge, wantAdd, wantRemove].filter(Boolean).length > 1) return refuse("Use one of --charge, --add-extra and --remove-extra at a time.");

  const save = (mutate) => {
    const all = readClients();
    const rec = { charged: null, currency: "USD", usdPerUnit: 1, extras: [], ...(all[name] ?? {}) };
    mutate(rec);
    rec.updated = new Date().toISOString();
    all[name] = rec;
    writeJson(clientsFile(), all);
  };

  if (wantCharge) {
    const raw = flagValue(rest, "--charge");
    const amount = raw === "" || raw === undefined ? NaN : Number(raw);
    if (!Number.isFinite(amount) || amount < 0) return refuse("--charge needs an amount of 0 or more.");
    const currency = (flagValue(rest, "--currency") ?? "USD").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) return refuse("--currency needs a three-letter code, such as USD or INR.");
    const rateRaw = flagValue(rest, "--rate");
    let rate = 1;
    if (currency !== "USD" && rateRaw === undefined) return refuse(`${currency} needs --rate (US dollars for 1 ${currency}). No rate is guessed.`);
    if (rateRaw !== undefined) {
      rate = rateRaw === "" ? NaN : Number(rateRaw);
      if (!Number.isFinite(rate) || rate <= 0) return refuse("--rate needs a number above 0.");
      if (currency === "USD" && rate !== 1) return refuse("USD has a rate of 1. Leave --rate out.");
    }
    save((rec) => Object.assign(rec, { charged: amount, currency, usdPerUnit: rate }));
  } else if (wantAdd) {
    const i = rest.indexOf("--add-extra");
    const label = (rest[i + 1] ?? "").trim();
    const valueRaw = rest[i + 2];
    const value = valueRaw === undefined || valueRaw === "" ? NaN : Number(valueRaw);
    if (!label || label.startsWith("--")) return refuse('--add-extra needs a label and a USD amount: --add-extra "domain" 12.');
    if (!Number.isFinite(value) || value < 0) return refuse("--add-extra needs a USD amount of 0 or more.");
    const id = `x-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36).padStart(2, "0")}`;
    save((rec) => rec.extras.push({ id, label, usd: value, ts: new Date().toISOString() }));
  } else if (wantRemove) {
    const id = flagValue(rest, "--remove-extra");
    if (!id || !(readClients()[name]?.extras ?? []).some((e) => e.id === id)) return refuse("No extra with that id.");
    save((rec) => {
      rec.extras = rec.extras.filter((e) => e.id !== id);
    });
  } else if (rest.length) return refuse(`Unknown argument ${rest[0]}.`);

  const c = clientCosts(name);
  done({ ok: true, ...c }, detailText(c));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
