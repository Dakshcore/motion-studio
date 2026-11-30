// Test for the Shopify platform: platforms/shopify, scripts/platform.mjs, platform-lib.mjs.
//   node scripts/fixtures/shopify-check.mjs [--no-build]
// It starts a stand-in Shopify Storefront API on 127.0.0.1, makes a throwaway site
// (sites/zz-shopify-check), connects it, builds it, serves it and reads the shop pages.
// It removes the site afterwards. Nothing leaves this computer.
// Prints "shopify-check: N passed". Exit 1 on a failure.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const NAME = "zz-shopify-check";
const site = path.join(root, "sites", NAME);
const noBuild = process.argv.includes("--no-build");

let passed = 0;
let failed = 0;
const check = (label, ok, extra = "") => {
  if (ok) passed++;
  else {
    failed++;
    console.log(`FAIL ${label} ${String(extra).slice(0, 400)}`);
  }
};
// Not spawnSync: the stand-in store below lives in this process and must keep answering.
const run = (script, ...a) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(root, "scripts", script), ...a], { cwd: root });
    let text = "";
    child.stdout.on("data", (d) => (text += d));
    child.stderr.on("data", (d) => (text += d));
    child.on("close", (status) => resolve({ status, text }));
  });
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));

// ---------------------------------------------------------------- 1. addresses
const lib = await import("../platform-lib.mjs");
check("store name alone accepted", lib.cleanStore("client.myshopify.com").url === "https://client.myshopify.com");
check("https address accepted, slash trimmed", lib.cleanStore("https://shop.client.com/").url === "https://shop.client.com");
check("http refused", !!lib.cleanStore("http://client.myshopify.com").error);
check("http on this computer accepted", lib.cleanStore("http://127.0.0.1:8080").url === "http://127.0.0.1:8080");
check("path refused", !!lib.cleanStore("client.myshopify.com/admin").error);
check("password refused", !!lib.cleanStore("https://a:b@client.myshopify.com").error);
check("query refused", !!lib.cleanStore("client.myshopify.com?x=1").error);
check("not an address refused", !!lib.cleanStore("client").error && !!lib.cleanStore("javascript:alert(1)").error && !!lib.cleanStore("").error);
check("platform list", lib.platformNames().includes("shopify") && lib.platformNames().includes("wordpress") && !lib.platformNames().includes("_shared"));
const libVersion = lib.SHOPIFY_API_VERSION;
const siteVersion = /API_VERSION = "([^"]+)"/.exec(fs.readFileSync(path.join(root, "platforms", "shopify", "files", "lib", "shopify.ts"), "utf8"))?.[1];
check("API version is the same in the studio and the site", !!libVersion && libVersion === siteVersion, `${libVersion} ${siteVersion}`);

// ---------------------------------------------------------------- 2. a stand-in store
let origin = "";
const money = (amount) => ({ amount, currencyCode: "EUR" });
const products = () => [
  {
    id: "gid://shopify/Product/1",
    handle: "first-thing",
    title: "First & best thing",
    availableForSale: true,
    descriptionHtml: `<h2>Heading in product</h2><p>Body of the first product.</p><script>window.pwned=1</script><p><a href="javascript:alert(1)">bad link</a> <a href="https://example.org/ok">good link</a></p><iframe src="https://example.org/embed"></iframe>`,
    featuredImage: { url: `${origin}/img/first.jpg`, altText: "First picture", width: 800, height: 1000 },
    images: { nodes: [{ url: `${origin}/img/first.jpg`, altText: "First picture", width: 800, height: 1000 }, { url: `${origin}/img/first-b.jpg`, altText: null, width: 800, height: 1000 }] },
    priceRange: { minVariantPrice: money("12.5"), maxVariantPrice: money("15.0") },
    variants: {
      nodes: [
        { id: "gid://shopify/ProductVariant/101", title: "Small", availableForSale: true, price: money("12.5") },
        { id: "gid://shopify/ProductVariant/102", title: "Large", availableForSale: false, price: money("15.0") },
      ],
    },
  },
  {
    id: "gid://shopify/Product/2",
    handle: "second-thing",
    title: "Second thing",
    availableForSale: true,
    descriptionHtml: "<p>Body of the second product.</p>",
    featuredImage: { url: "https://cdn.fixture.test/second.jpg", altText: "Second picture", width: 600, height: 600 },
    images: { nodes: [] },
    priceRange: { minVariantPrice: money("40.0"), maxVariantPrice: money("40.0") },
    variants: { nodes: [{ id: "gid://shopify/ProductVariant/201?shop=1", title: "Default Title", availableForSale: true, price: money("40.0") }] },
  },
  {
    id: "gid://shopify/Product/3",
    handle: "gone-thing",
    title: "Gone thing",
    availableForSale: false,
    descriptionHtml: "<p>Body of the third product.</p>",
    featuredImage: null,
    images: { nodes: [] },
    priceRange: { minVariantPrice: money("9.0"), maxVariantPrice: money("9.0") },
    variants: { nodes: [{ id: "gid://shopify/ProductVariant/301", title: "Default Title", availableForSale: false, price: money("9.0") }] },
  },
];
const hits = [];
const store = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const send = (status, body, headers = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(JSON.stringify(body));
  };
  let text = "";
  req.on("data", (d) => (text += d));
  req.on("end", () => {
    hits.push(`${req.method} ${url.pathname} token:${req.headers["x-shopify-storefront-access-token"] ? "yes" : "no"}`);
    if (url.pathname.startsWith("/locked/")) return send(403, { errors: "forbidden" });
    if (url.pathname.startsWith("/moved/")) return send(301, {}, { location: "https://www.fixture.test/api" });
    if (url.pathname.startsWith("/refuses/")) return send(200, { errors: [{ message: "Field 'nope' doesn't exist" }] });
    if (url.pathname.startsWith("/html/")) {
      res.writeHead(200, { "content-type": "text/html" });
      return res.end("<html>not json</html>");
    }
    if (url.pathname !== `/api/${libVersion}/graphql.json` || req.method !== "POST") return send(404, { errors: "Not Found" });
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return send(400, { errors: [{ message: "bad body" }] });
    }
    const query = String(body.query ?? "");
    const all = products();
    if (query.includes("product(handle")) return send(200, { data: { product: all.find((p) => p.handle === body.variables?.handle) ?? null } });
    const first = Number(body.variables?.first) || 10;
    return send(200, { data: { shop: { name: "Fixture Store" }, products: { pageInfo: { hasNextPage: all.length > first }, nodes: all.slice(0, first) } } });
  });
});
const port = await listen(store);
origin = `http://127.0.0.1:${port}`;

{
  const ok = await lib.checkShopify(origin);
  check("check: answers", ok.ok && ok.total === 3 && ok.title === "Fixture Store" && ok.more === false, JSON.stringify(ok));
  check("check: other picture host found", JSON.stringify(ok.otherHosts) === JSON.stringify(["cdn.fixture.test"]), JSON.stringify(ok.otherHosts));
  check("check: no token sent", hits.length > 0 && hits.every((h) => h.endsWith("token:no")), hits.join(" "));
  check("check: 404 explained", (await lib.checkShopify(`${origin}/nothing`)).error.includes("not found"));
  check("check: 403 explained", (await lib.checkShopify(`${origin}/locked`)).error.includes("refused"));
  const moved = await lib.checkShopify(`${origin}/moved`);
  check("check: redirect explained, not followed", !moved.ok && moved.movedTo === "https://www.fixture.test" && moved.error.includes("sends visitors on"), JSON.stringify(moved));
  check("check: GraphQL refusal explained", (await lib.checkShopify(`${origin}/refuses`)).error.includes("refused the question"));
  check("check: not JSON explained", (await lib.checkShopify(`${origin}/html`)).error.includes("not JSON"));
  check("check: dead address explained", (await lib.checkShopify("http://127.0.0.1:1")).error.includes("No answer"));
}

// ---------------------------------------------------------------- 3. a throwaway site
if (fs.existsSync(site)) {
  console.log(`sites/${NAME} already exists. Remove it first.`);
  process.exit(1);
}
const launch = path.join(root, "..", ".claude", "launch.json");
const launchBefore = fs.existsSync(launch) ? fs.readFileSync(launch, "utf8") : null;
let server = null;
try {
  let r = await run("new-site.mjs", NAME, "--platform=shopify", "--no-install");
  check("site made", r.status === 0 && r.text.includes("sample products") && r.text.includes("myshopify.com"), r.text);
  const configFile = path.join(site, "site.config.json");
  const placeholdersFile = path.join(site, "placeholders.json");
  let config = readJson(configFile);
  check("config: platform recorded, hidden from search", config.platform === "shopify" && config.shopify?.url === "" && config.indexable === false && !("wordpress" in config), JSON.stringify(config));
  check("config: Shopify's picture host allowed from the start", JSON.stringify(config.shopify?.imageHosts) === '["cdn.shopify.com"]', JSON.stringify(config));
  for (const f of ["lib/shopify.ts", "lib/safe-html.ts", "lib/shopify-sample.json", "components/SafeHtml.tsx", "components/ShopProductList.tsx", "app/shop/page.tsx", "app/shop/[handle]/page.tsx"]) {
    check(`file copied: ${f}`, fs.existsSync(path.join(site, f)));
  }
  check("no WordPress files", !fs.existsSync(path.join(site, "lib", "wordpress.ts")) && !fs.existsSync(path.join(site, "app", "blog")));
  const source = ["lib/shopify.ts", "app/shop/page.tsx", "app/shop/[handle]/page.tsx", "components/ShopProductList.tsx"].map((f) => fs.readFileSync(path.join(site, f), "utf8")).join("\n");
  check("no token, key or raw HTML in the site's Shopify code", !/access-token|NEXT_PUBLIC|process\.env|dangerouslySetInnerHTML|innerHTML/i.test(source));
  const openEntry = () => readJson(placeholdersFile).find((e) => e.id === "platform-shopify-store");
  check("placeholder open", openEntry()?.status === "open", fs.readFileSync(placeholdersFile, "utf8"));

  r = await run("platform.mjs", NAME, "--add=wordpress");
  check("second platform refused", r.status === 1 && r.text.includes("already has a platform"), r.text);
  r = await run("platform.mjs", NAME);
  check("state: not connected", r.status === 0 && r.text.includes("Not connected") && r.text.includes("sample products"), r.text);
  r = await run("platform.mjs", NAME, "--check");
  check("check with no address exits 1", r.status === 1, r.text);

  r = await run("publish.mjs", NAME, "--confirm", "--dry-run");
  check("publish refused while not connected", r.status === 1 && r.text.includes("not connected to Shopify"), r.text);
  r = await run("handover.mjs", NAME, "--no-zip");
  check("handover refused while not connected", r.status === 1 && r.text.includes("not connected to Shopify"), r.text);

  r = await run("platform.mjs", NAME, "--url", "http://example.com");
  check("http address refused, not saved", r.status === 1 && readJson(configFile).shopify.url === "", r.text);
  r = await run("platform.mjs", NAME, "--url", "http://127.0.0.1:1");
  check("address with no store refused, not saved", r.status === 1 && r.text.includes("Not saved") && readJson(configFile).shopify.url === "", r.text);
  check("placeholder still open after refusals", openEntry()?.status === "open");

  r = await run("platform.mjs", NAME, "--url", `${origin}/`);
  config = readJson(configFile);
  check("address saved", r.status === 0 && config.shopify.url === origin && r.text.includes('"Fixture Store"') && r.text.includes("3 products"), r.text);
  check("other settings kept", config.indexable === false && config.comments === false && config.platform === "shopify", JSON.stringify(config));
  check("other picture host named", r.text.includes("--image-host cdn.fixture.test") && !r.text.includes("--image-host cdn.shopify.com"), r.text);
  check("placeholder resolved", openEntry()?.status === "resolved");

  r = await run("platform.mjs", NAME, "--image-host", "cdn.fixture.test");
  check("host saved beside Shopify's", r.status === 0 && JSON.stringify(readJson(configFile).shopify.imageHosts) === '["cdn.fixture.test","cdn.shopify.com"]', r.text);
  r = await run("platform.mjs", NAME, "--check");
  check("check passes, host no longer missing", r.status === 0 && r.text.includes("3 products") && !r.text.includes("--image-host"), r.text);

  r = await run("publish.mjs", NAME, "--confirm", "--dry-run");
  check("publish refuses an address on this computer", r.status === 1 && r.text.includes("on this computer") && r.text.includes("QA"), r.text);
  check("an https address is no problem", (await lib.platformProblem({ platform: "shopify", shopify: { url: "https://client.myshopify.com" } }, NAME, { ask: false })) === "");

  // ---------------------------------------------------------------- 4. build and read
  if (!noBuild) {
    const sh = (command, opts = {}) =>
      new Promise((resolve) => {
        const child = spawn(command, { cwd: site, shell: true, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" }, ...opts });
        let out = "";
        child.stdout?.on("data", (d) => (out += d));
        child.stderr?.on("data", (d) => (out += d));
        child.on("close", (code) => resolve({ code, out }));
      });
    hits.length = 0;
    const lint = await sh("npm run lint");
    check("lint passes", lint.code === 0, lint.out.slice(-1500));
    const build = await sh("npm run build");
    check("build passes", build.code === 0, build.out.slice(-1500));
    check("build asked the store, with no token", hits.some((h) => h.startsWith("POST /api/")) && hits.every((h) => h.endsWith("token:no")), hits.join(" "));
    check("build made the product pages", /\/shop\/first-thing/.test(build.out) || build.out.includes("/shop/[handle]"), build.out.slice(-1500));

    const free = http.createServer();
    const sitePort = await listen(free);
    await new Promise((resolve) => free.close(resolve));
    server = spawn(`npx next start -p ${sitePort} -H 127.0.0.1`, { cwd: site, shell: true, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
    const base = `http://127.0.0.1:${sitePort}`;
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      up = await fetch(base, { signal: AbortSignal.timeout(2000) }).then((x) => x.ok, () => false);
    }
    check("site answers", up);
    if (up) {
      const page = async (route) => {
        const res = await fetch(base + route, { redirect: "manual" });
        return { status: res.status, html: await res.text(), headers: res.headers };
      };
      const list = await page("/shop");
      check("/shop: 200 with the three titles", list.status === 200 && ["First &amp; best thing", "Second thing", "Gone thing"].every((t) => list.html.includes(t)), list.status);
      check("/shop: no sample note", !list.html.includes("not connected to Shopify"));
      check("/shop: one h1", (list.html.match(/<h1[\s>]/g) ?? []).length === 1);
      check("/shop: prices in the store's currency, range and sold out marked", list.html.includes("€12.50") && list.html.includes("€40.00") && /From\s*(<!-- -->)?€12\.50/.test(list.html) && list.html.includes("Sold out"), list.html.match(/€[\d.]+/g));
      check("/shop: links to the product pages", list.html.includes('href="/shop/first-thing"') && list.html.includes('href="/shop/gone-thing"'));
      const csp = list.headers.get("content-security-policy") ?? "";
      const img = csp.split(";").find((part) => part.trim().startsWith("img-src")) ?? "";
      check("picture rule names the store and the picture hosts", img.includes(origin) && img.includes("https://cdn.shopify.com") && img.includes("https://cdn.fixture.test"), img);
      check("only the picture rule names them", !csp.replace(img, "").includes("127.0.0.1") && !csp.replace(img, "").includes("shopify") && !csp.replace(img, "").includes("fixture.test"), csp);

      const one = await page("/shop/first-thing");
      check("product: 200 with body text", one.status === 200 && one.html.includes("Body of the first product.") && one.html.includes("Heading in product"), one.status);
      check("product: script from Shopify gone", !one.html.includes("window.pwned"));
      check("product: javascript link gone, good link kept", !one.html.includes("javascript:alert") && one.html.includes("https://example.org/ok"));
      check("product: iframe gone", !/<iframe/i.test(one.html));
      check("product: pictures kept", one.html.includes("/img/first.jpg") && one.html.includes("/img/first-b.jpg"));
      check("product: one h1, title escaped", (one.html.match(/<h1[\s>]/g) ?? []).length === 1 && one.html.includes("First &amp; best thing"));
      check("product: buy link for the variant in stock", one.html.includes(`href="${origin}/cart/101:1"`), one.html.match(/href="[^"]*cart[^"]*"/g));
      check("product: no buy link for the sold-out variant", !one.html.includes("/cart/102:1") && one.html.includes("Sold out"));

      const two = await page("/shop/second-thing");
      check("product with one variant: one Buy now link", two.status === 200 && two.html.includes(`href="${origin}/cart/201:1"`) && two.html.includes("Buy now"));
      const gone = await page("/shop/gone-thing");
      check("sold-out product: no buy link", gone.status === 200 && !gone.html.includes("/cart/") && gone.html.includes("Sold out"));

      check("unknown product: 404", (await page("/shop/no-such-thing")).status === 404);
      check("home page still answers", (await page("/")).status === 200);
    }
  }

  r = await run("platform.mjs", NAME, "--clear");
  check("clear: address gone, placeholder open again", r.status === 0 && readJson(configFile).shopify.url === "" && openEntry()?.status === "open", r.text);
  check("clear: picture hosts kept", readJson(configFile).shopify.imageHosts.length === 2);
} finally {
  if (server?.pid) {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"]);
    else server.kill("SIGKILL");
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  store.close();
  for (let i = 0; i < 5 && fs.existsSync(site); i++) {
    try {
      fs.rmSync(site, { recursive: true, force: true });
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  if (fs.existsSync(site)) console.log(`Could not remove sites/${NAME}. Remove it by hand.`);
  if (launchBefore !== null && fs.readFileSync(launch, "utf8") !== launchBefore) fs.writeFileSync(launch, launchBefore);
}

console.log(`shopify-check: ${passed} passed${failed ? `, ${failed} failed` : ""}`);
process.exit(failed ? 1 : 0);
