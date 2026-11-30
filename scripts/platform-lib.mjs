// Shared by new-site, platform, publish and handover: the content platforms a site can read
// from. A platform is a folder in platforms/<id>/ with platform.json and files/, the files
// that are copied into the site.
import fs from "node:fs";
import path from "node:path";
import { readJson, root, writeJson } from "./lib.mjs";

const platformsDir = path.join(root, "platforms");

/** The ids of the platforms this studio has: ["wordpress", ...]. */
export function platformNames() {
  if (!fs.existsSync(platformsDir)) return [];
  return fs
    .readdirSync(platformsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^[a-z0-9-]+$/.test(d.name) && fs.existsSync(path.join(platformsDir, d.name, "platform.json")))
    .map((d) => d.name)
    .sort();
}

export const platformInfo = (id) => (platformNames().includes(id) ? readJson(path.join(platformsDir, id, "platform.json")) : null);

// The files a platform adds to a site: its own, and the ones every platform shares
// (platforms/_shared/files: the safe HTML reader). Each is { from, to }, "to" inside the site.
function overlayFiles(id) {
  const list = [];
  for (const folder of ["_shared", id]) {
    const from = path.join(platformsDir, folder, "files");
    if (!fs.existsSync(from)) continue;
    for (const e of fs.readdirSync(from, { recursive: true, withFileTypes: true })) {
      if (e.isFile()) list.push({ from: path.join(e.parentPath, e.name), to: path.relative(from, path.join(e.parentPath, e.name)) });
    }
  }
  return list;
}

/**
 * Copies a platform's files into a site and records it in site.config.json and
 * placeholders.json. It only adds files: if one of them is already in the site, nothing is
 * changed. Returns { error, warnings, files }. "error" is "" when it worked.
 */
export function applyPlatform(dir, id) {
  const info = platformInfo(id);
  if (!info) return { error: `There is no platform "${id}". This studio has: ${platformNames().join(", ") || "none"}.`, warnings: [], files: [] };
  const configFile = path.join(dir, "site.config.json");
  const config = readJson(configFile);
  if (!config || typeof config.indexable !== "boolean") return { error: "The site has no site.config.json. Run npm run migrate first.", warnings: [], files: [] };
  if (config.platform) return { error: `The site already has a platform: ${config.platform}.`, warnings: [], files: [] };

  const files = overlayFiles(id);
  const taken = files.map((f) => f.to).filter((f) => fs.existsSync(path.join(dir, f)));
  if (taken.length) return { error: `These files are already in the site, so nothing was added: ${taken.map((f) => f.split(path.sep).join("/")).join(", ")}`, warnings: [], files: [] };

  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(dir, f.to)), { recursive: true });
    fs.copyFileSync(f.from, path.join(dir, f.to));
  }
  writeJson(configFile, { ...config, platform: id, ...(info.config ?? {}) });

  if (info.placeholder?.id) {
    const file = path.join(dir, "placeholders.json");
    const current = readJson(file, []);
    const list = Array.isArray(current) ? current : [];
    if (!list.some((e) => e?.id === info.placeholder.id)) writeJson(file, [...list, { ...info.placeholder, status: "open" }]);
  }

  const warnings = [];
  const nextConfig = ["next.config.ts", "next.config.mjs", "next.config.js"].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
  if (!nextConfig || !fs.readFileSync(nextConfig, "utf8").includes("site.config.json")) {
    warnings.push("This site's next.config does not read site.config.json (it was made before platforms). Copy next.config.ts from template/, or pictures from the platform's address will not load.");
  }
  return { error: "", warnings, files: files.map((f) => f.to.split(path.sep).join("/")) };
}

/** Sets a placeholder entry's status, if the site has that entry. */
export function setPlaceholder(dir, id, status) {
  const file = path.join(dir, "placeholders.json");
  const list = readJson(file, []);
  if (!Array.isArray(list)) return;
  const entry = list.find((e) => e?.id === id);
  if (entry && entry.status !== status) {
    entry.status = status;
    writeJson(file, list);
  }
}

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;

/**
 * Checks an address typed by the owner. Returns { url } without a trailing slash, or
 * { error }. https only, except on this computer. No user name, query or fragment.
 */
export function cleanAddress(given) {
  let url;
  try {
    url = new URL(String(given ?? "").trim());
  } catch {
    return { error: "That is not a full address. Give it like https://client.com" };
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL.test(url.hostname))) return { error: "The address must start with https://" };
  if (url.username || url.password) return { error: "Leave the user name and password out of the address." };
  if (url.search || url.hash) return { error: "Leave everything after ? or # out of the address." };
  return { url: (url.origin + url.pathname).replace(/\/+$/, "") };
}

export const cleanHost = (given) => (/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(String(given ?? "")) ? String(given).toLowerCase() : "");

/**
 * Asks a WordPress site for its newest posts, the same way the built site does.
 * Returns { ok, error, total, title, otherHosts, movedTo }. "otherHosts" are the hosts,
 * other than the site's own, that the pictures in those posts come from.
 */
export async function checkWordpress(url) {
  const fail = (error) => ({ ok: false, error, total: 0, title: "", otherHosts: [], movedTo: "" });
  let res;
  try {
    res = await fetch(`${url}/wp-json/wp/v2/posts?per_page=10&_embed=1`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20000) });
  } catch (e) {
    return fail(`No answer from ${url} (${e?.name === "TimeoutError" ? "timed out after 20 seconds" : "could not connect"}).`);
  }
  if (res.status === 404) return fail(`${url}/wp-json/wp/v2/posts was not found. Is this a WordPress site? In WordPress, Settings > Permalinks must be set to anything other than "Plain". A site hosted on wordpress.com is not supported.`);
  if (res.status === 401 || res.status === 403) return fail(`WordPress refused (${res.status}). A security plugin or a login wall is blocking the public REST API.`);
  if (!res.ok) return fail(`WordPress answered ${res.status}.`);
  let rows;
  try {
    rows = await res.json();
  } catch {
    return fail("The answer was not JSON, so this is not the WordPress REST API.");
  }
  if (!Array.isArray(rows) || rows.some((r) => typeof r?.slug !== "string" || typeof r?.title?.rendered !== "string" || typeof r?.content?.rendered !== "string")) {
    return fail("The answer does not look like a list of WordPress posts.");
  }
  const own = new URL(url).host;
  const hosts = new Set();
  const seen = (address) => {
    try {
      const host = new URL(address).host;
      if (host && host !== own) hosts.add(host);
    } catch {}
  };
  for (const row of rows) {
    for (const m of row.content.rendered.matchAll(/<img\b[^>]*?\bsrc\s*=\s*["']?(https?:\/\/[^"'\s>]+)/gi)) seen(m[1]);
    const media = row._embedded?.["wp:featuredmedia"]?.[0]?.source_url;
    if (typeof media === "string") seen(media);
  }
  const finalOrigin = new URL(res.url).origin;
  return {
    ok: true,
    error: "",
    total: Number(res.headers.get("x-wp-total")) || rows.length,
    title: rows[0] ? String(rows[0].title.rendered).replace(/<[^>]*>/g, "").slice(0, 80) : "",
    otherHosts: [...hosts].sort(),
    movedTo: finalOrigin !== new URL(url).origin ? finalOrigin : "",
  };
}

/** Keep equal to API_VERSION in platforms/shopify/files/lib/shopify.ts. */
export const SHOPIFY_API_VERSION = "2026-10";

/**
 * Checks a Shopify store address typed by the owner. "client.myshopify.com" is read as
 * https://client.myshopify.com. Returns { url } (the store's origin, no path) or { error }.
 */
export function cleanStore(given) {
  const text = String(given ?? "").trim();
  const clean = cleanAddress(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) || /^(javascript|data|mailto):/i.test(text) ? text : `https://${text}`);
  if (clean.error) return { error: clean.error.replace("https://client.com", "client.myshopify.com") };
  const url = new URL(clean.url);
  if (url.pathname !== "/" && url.pathname !== "") return { error: "Give the store's address only, like client.myshopify.com (nothing after the first /)." };
  if (!url.hostname.includes(".") && !LOCAL.test(url.hostname)) return { error: "That is not a store address. Give it like client.myshopify.com" };
  return { url: url.origin };
}

/**
 * Asks a Shopify store for its first products, the same way the built site does: the
 * Storefront API, with no token. Returns { ok, error, total, more, title, otherHosts, movedTo }.
 * "total" counts up to ten products, "title" is the shop's name, "otherHosts" are the hosts
 * the product pictures come from.
 */
export async function checkShopify(url) {
  const fail = (error, movedTo = "") => ({ ok: false, error, total: 0, more: false, title: "", otherHosts: [], movedTo });
  const endpoint = `${url}/api/${SHOPIFY_API_VERSION}/graphql.json`;
  let res;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      // A redirect would turn the question into a plain page request, so it is reported instead.
      redirect: "manual",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ query: "{ shop { name } products(first: 10) { pageInfo { hasNextPage } nodes { handle title featuredImage { url } } } }" }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    return fail(`No answer from ${url} (${e?.name === "TimeoutError" ? "timed out after 20 seconds" : "could not connect"}).`);
  }
  if (res.status >= 300 && res.status < 400) {
    let to = "";
    try {
      to = new URL(res.headers.get("location") ?? "", url).origin;
    } catch {}
    return fail(`${url} sends visitors on to ${to || "another address"}. Give that address instead, or the store's own <name>.myshopify.com address.`, to);
  }
  if (res.status === 404) return fail(`${endpoint} was not found. Is this a Shopify store? Give the store's <name>.myshopify.com address.`);
  if (res.status === 401 || res.status === 403) return fail(`Shopify refused (${res.status}). This store does not answer without a token, which this studio does not use.`);
  if (res.status === 402 || res.status === 423) return fail(`Shopify answered ${res.status}: the store is frozen or locked.`);
  if (!res.ok) return fail(`Shopify answered ${res.status}.`);
  let body;
  try {
    body = await res.json();
  } catch {
    return fail("The answer was not JSON, so this is not the Shopify Storefront API.");
  }
  if (Array.isArray(body?.errors) && body.errors.length) return fail(`Shopify refused the question: ${String(body.errors[0]?.message ?? "no reason given").slice(0, 200)}`);
  const rows = body?.data?.products?.nodes;
  if (typeof body?.data?.shop?.name !== "string" || !Array.isArray(rows) || rows.some((r) => typeof r?.handle !== "string" || typeof r?.title !== "string")) {
    return fail("The answer does not look like a Shopify store's products.");
  }
  const own = new URL(url).host;
  const hosts = new Set();
  for (const row of rows) {
    try {
      const host = new URL(row.featuredImage?.url).host;
      if (host && host !== own) hosts.add(host);
    } catch {}
  }
  return { ok: true, error: "", total: rows.length, more: body.data.products.pageInfo?.hasNextPage === true, title: body.data.shop.name.slice(0, 80), otherHosts: [...hosts].sort(), movedTo: "" };
}

/**
 * What the scripts need to know about each platform: the key of its settings in
 * site.config.json, its name, what it holds, and how to read and check an address.
 */
export const PLATFORMS = {
  wordpress: { key: "wordpress", name: "WordPress", things: "posts", example: "https://client.com", clean: cleanAddress, check: checkWordpress },
  shopify: { key: "shopify", name: "Shopify", things: "products", example: "client.myshopify.com", clean: cleanStore, check: checkShopify },
};

/**
 * Whether a site's platform is connected and answers now, for publish and handover.
 * Returns "" when the site has no platform or all is well, else the reason. "ask: false"
 * skips the network.
 */
export async function platformProblem(config, name, { ask = true } = {}) {
  if (!config?.platform) return "";
  const p = PLATFORMS[config.platform];
  if (!p) return `This script does not know the platform "${config.platform}".`;
  const address = typeof config[p.key]?.url === "string" ? config[p.key].url : "";
  if (!address) return `The site is not connected to ${p.name}, so it shows sample ${p.things}. Run: npm run platform -- ${name} --url <address>`;
  // An http address is only ever one on this computer (see cleanAddress). The live site could not reach it.
  if (!address.startsWith("https://")) return `The ${p.name} address ${address} is on this computer, so the live site could not reach it. Save the real one: npm run platform -- ${name} --url ${p.example}`;
  if (!ask) return "";
  const answer = await p.check(address);
  return answer.ok ? "" : `${p.name} did not answer as expected. ${answer.error}`;
}
