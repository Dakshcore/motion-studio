// Extra QA checks, added to the gate by qa-check.mjs:
//   - a JavaScript budget per page (warn and fail limits, in kB, from "qa.perf" in
//     studio/build-config.json),
//   - axe-core accessibility results (contrast, labels, landmarks), folded into the design notes,
//   - a link and SEO sweep: one title per page, one h1, a description and a share picture,
//     internal links that resolve, and robots.txt that matches the site's indexable switch.
// Budget failures, broken internal links and a robots.txt that contradicts site.config.json
// fail the gate. Everything else is advice.
//
// axe-core needs @axe-core/playwright. When it is not installed the check is skipped and the
// report says so (`a11y.available: false`); nothing else is affected.
import fs from "node:fs";
import path from "node:path";
import { readJson, root } from "./lib.mjs";

export function extrasConfig() {
  const qa = (readJson(path.join(root, "studio", "build-config.json"), {}) ?? {}).qa ?? {};
  const perf = qa.perf ?? {};
  const kb = (v, fallback) => (Number.isFinite(v) && v >= 0 ? v : fallback);
  return { warnKb: kb(perf.warnKb, 300), failKb: kb(perf.failKb, 500), axe: qa.axe !== false };
}

/** Runs in the page. What the budget and the SEO sweep need from one page. */
export function collectInPage() {
  const meta = (sel, attr = "content") => document.querySelector(sel)?.getAttribute(attr) ?? "";
  let js = 0;
  for (const e of performance.getEntriesByType("resource")) {
    if (e.initiatorType !== "script" && !/\.js(\?|$)/.test(e.name)) continue;
    js += e.transferSize || e.encodedBodySize || e.decodedBodySize || 0;
  }
  const links = [...new Set([...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href") ?? ""))]
    .filter((h) => h.startsWith("/") && !h.startsWith("//"))
    .map((h) => h.split("#")[0].split("?")[0])
    .filter(Boolean);
  return {
    perf: { jsBytes: js },
    seo: {
      title: document.title.trim(),
      description: meta('meta[name="description"]').trim(),
      ogImage: meta('meta[property="og:image"]'),
      h1: [...document.querySelectorAll("h1")].length,
      links: [...new Set(links)],
    },
  };
}

/** Budget findings for one page: { fail, warn } as lists of text. */
export function budgetFindings(route, jsBytes, { warnKb, failKb }) {
  const kb = Math.round(jsBytes / 1024);
  const out = { kb, fail: [], warn: [] };
  if (failKb > 0 && kb > failKb) out.fail.push(`${route}: ${kb} kB of JavaScript is over the limit of ${failKb} kB (qa.perf.failKb)`);
  else if (warnKb > 0 && kb > warnKb) out.warn.push(`${route}: ${kb} kB of JavaScript is over ${warnKb} kB (qa.perf.warnKb)`);
  return out;
}

/** Runs axe on each address in a reduced-motion desktop page. CSP is bypassed so axe can be injected. */
export async function runAxe(browser, base, routes) {
  let AxeBuilder;
  try {
    ({ default: AxeBuilder } = await import("@axe-core/playwright"));
  } catch {
    return { available: false, note: "@axe-core/playwright is not installed (npm install -D @axe-core/playwright), so accessibility rules were not run.", pages: [] };
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", bypassCSP: true });
  const pages = [];
  try {
    for (const route of routes) {
      const page = await context.newPage();
      try {
        await page.goto(base + route, { waitUntil: "load", timeout: 30000 });
        await page.waitForTimeout(500);
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        pages.push({
          route,
          violations: result.violations.map((v) => ({
            id: v.id,
            impact: v.impact ?? "",
            help: v.help,
            count: v.nodes.length,
            target: String(v.nodes[0]?.target?.[0] ?? "").slice(0, 120),
          })),
        });
      } catch (e) {
        pages.push({ route, error: String(e.message || e).slice(0, 200), violations: [] });
      } finally {
        await page.close().catch(() => {});
      }
    }
  } finally {
    await context.close().catch(() => {});
  }
  return { available: true, pages };
}

/**
 * The link and SEO sweep. `found` is [{ route, seo }] from the desktop-motion pass of each
 * page; `routes` is every address the gate checked. Fetches are made to the local server.
 */
export async function seoSweep(base, site, found, routes) {
  const failures = [];
  const notes = [];
  const known = new Set(routes);

  const titles = new Map();
  for (const { route, seo } of found) {
    if (!seo.title) notes.push(`${route}: the page has no title`);
    else titles.set(seo.title, [...(titles.get(seo.title) ?? []), route]);
    if (seo.h1 !== 1) notes.push(`${route}: ${seo.h1} h1 headings (one is expected)`);
    if (!seo.description) notes.push(`${route}: no meta description`);
    if (!seo.ogImage) notes.push(`${route}: no og:image, so shared links show no picture`);
  }
  for (const [title, rs] of titles) if (rs.length > 1) notes.push(`${rs.join(", ")} share the title "${title.slice(0, 60)}"`);

  // Internal links that point at a page the gate did not check are fetched once each.
  const toCheck = new Set();
  for (const { seo } of found) for (const href of seo.links) if (!known.has(href) && !/\.(png|jpe?g|webp|avif|svg|ico|mp4|webm|pdf|zip|xml|txt)$/i.test(href) && !href.startsWith("/_next/")) toCheck.add(href);
  for (const { route, seo } of found) for (const href of seo.links) if (known.has(href) || href === "/") toCheck.delete(href);
  for (const href of [...toCheck].slice(0, 40)) {
    try {
      const res = await fetch(base + href, { redirect: "follow", signal: AbortSignal.timeout(10000) });
      if (res.status >= 400) failures.push(`link ${href} answers ${res.status}`);
    } catch (e) {
      failures.push(`link ${href} could not be fetched (${String(e.message || e).slice(0, 80)})`);
    }
  }

  // robots.txt must agree with the site's switch.
  if (site) {
    const config = readJson(path.join(root, "sites", site, "site.config.json"));
    if (config && typeof config.indexable === "boolean") {
      try {
        const res = await fetch(base + "/robots.txt", { signal: AbortSignal.timeout(10000) });
        const text = res.ok ? await res.text() : "";
        const blocksAll = /^\s*Disallow:\s*\/\s*$/im.test(text);
        if (!res.ok) failures.push(`/robots.txt answers ${res.status}`);
        else if (!config.indexable && !blocksAll) failures.push('site.config.json says "indexable": false but /robots.txt does not disallow everything');
        else if (config.indexable && blocksAll) failures.push('site.config.json says "indexable": true but /robots.txt still disallows everything');
        else if (config.indexable && !/^\s*Sitemap:/im.test(text)) notes.push("indexable site: /robots.txt names no sitemap");
        if (config.indexable) {
          const sm = await fetch(base + "/sitemap.xml", { signal: AbortSignal.timeout(10000) }).catch(() => null);
          if (!sm || !sm.ok) notes.push("indexable site: /sitemap.xml is missing");
        }
      } catch (e) {
        failures.push(`/robots.txt could not be fetched (${String(e.message || e).slice(0, 80)})`);
      }
    }
  }
  return { pass: failures.length === 0, failures, notes };
}

/** True when `file` exists. Kept here so the asset check and the gate share one place for paths. */
export const exists = (file) => fs.existsSync(file);
