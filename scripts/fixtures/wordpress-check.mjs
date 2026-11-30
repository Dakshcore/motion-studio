// Test for the WordPress platform: platforms/wordpress, scripts/platform.mjs, platform-lib.mjs.
//   node scripts/fixtures/wordpress-check.mjs [--no-build]
// It starts a stand-in WordPress REST API on 127.0.0.1, makes a throwaway site
// (sites/zz-wordpress-check), connects it, builds it, serves it and reads the blog pages.
// It removes the site afterwards. Nothing leaves this computer.
// Prints "wordpress-check: N passed". Exit 1 on a failure.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const NAME = "zz-wordpress-check";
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
// Not spawnSync: the stand-in WordPress below lives in this process and must keep answering.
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

// ---------------------------------------------------------------- 1. the HTML reader
const { parseHtml, plainText, decodeEntities } = await import(pathToFileURL(path.join(root, "platforms", "_shared", "files", "lib", "safe-html.ts")).href);
const flat = (nodes) => JSON.stringify(nodes);
{
  const out = flat(parseHtml('<p>Hello <strong>there</strong></p><script>alert(1)</script><p onclick="x()">Two</p>'));
  check("script removed with its text", !out.includes("alert") && !out.includes("script"), out);
  check("event handler dropped", !out.includes("onclick") && out.includes("Two"), out);
  check("text and tags kept", out.includes('"tag":"strong"') && out.includes("Hello"), out);

  const links = flat(parseHtml('<a href="javascript:alert(1)">a</a><a href=" JaVa\tscript:alert(1)">b</a><a href="data:text/html,x">c</a><a href="https://example.com/x">d</a><a href="/local">e</a>'));
  check("javascript and data links lose their address", !/javascript|data:text/i.test(links), links);
  check("https and local links kept", links.includes("https://example.com/x") && links.includes("/local"), links);
  check("outside link gets rel", links.includes("noopener"), links);

  const imgs = flat(parseHtml('<img src="https://cdn.example.com/a.jpg" alt="A" width="600" height="400" onerror="x()" style="x"><img src="javascript:x"><img src="//evil.example/a.png">'));
  check("picture kept with size and alt", imgs.includes("https://cdn.example.com/a.jpg") && imgs.includes('"alt":"A"') && imgs.includes("600"), imgs);
  check("picture attributes filtered", !imgs.includes("onerror") && !imgs.includes("style") && !imgs.includes("javascript") && !imgs.includes("evil.example"), imgs);

  const frames = flat(parseHtml('<iframe src="https://example.com"></iframe><style>p{}</style><form><input name="a"></form><svg><script>x</script></svg><object data="x"></object><p>after</p>'));
  check("iframe, style, form, svg, object removed", !/iframe|style|form|input|svg|object/.test(frames) && frames.includes("after"), frames);

  const h1 = flat(parseHtml("<h1>Title</h1>"));
  check("h1 becomes h2", h1.includes('"tag":"h2"') && !h1.includes('"tag":"h1"'), h1);

  const unknown = flat(parseHtml("<custom-thing><p>inside</p></custom-thing>"));
  check("unknown tag dropped, children kept", !unknown.includes("custom-thing") && unknown.includes("inside"), unknown);

  check("broken HTML does not throw", (() => { try { parseHtml("<p><b>open <i>never closed <a href='x"); parseHtml("</div></div><"); parseHtml("<".repeat(5000)); return true; } catch { return false; } })());
  check("deep nesting does not throw", (() => { try { parseHtml("<div>".repeat(5000) + "x"); return true; } catch { return false; } })());
  check("entities decoded", decodeEntities("Fish &amp; chips &#8217; &#x41; &lt;b&gt;") === "Fish & chips ’ A <b>");
  check("plain text strips tags", plainText("<p>One <em>two</em></p>\n<script>bad()</script>").replace(/\s+/g, " ").trim() === "One two", plainText("<p>One <em>two</em></p>\n<script>bad()</script>"));
  const away = flat(parseHtml('<a href="//evil.example/x">a</a><a href="/\\evil.example/x">b</a><a href="/ /evil.example/x">c</a><a href="/local page">d</a><a href="https://example.com/a b.pdf">e</a>'));
  check("links that start // or /\\ lose their address", !away.includes("evil.example"), away);
  check("a space inside an address is kept as %20", away.includes("/local%20page") && away.includes("https://example.com/a%20b.pdf"), away);
  const cut = flat(parseHtml("<p>kept</p><!-- never closed <p>lost</p>")) + flat(parseHtml("<p>kept</p><a href='never closed <p>lost</p>"));
  check("a tag or comment that never ends drops the rest", cut.includes("kept") && !cut.includes("lost"), cut);
  check("plain text keeps a lone <", plainText("1 < 2") === "1 < 2" && plainText("a <!-- x --> b <style>p{}</style> c") === "a b c", plainText("1 < 2"));
  const timed = (fn) => { const t = Date.now(); fn(); return Date.now() - t; };
  const slow = [timed(() => parseHtml("<a ".repeat(40000))), timed(() => parseHtml('<a "'.repeat(40000))), timed(() => parseHtml("<!--".repeat(40000))), timed(() => plainText("<".repeat(40000))), timed(() => plainText("<!--".repeat(40000))), timed(() => plainText("<script ".repeat(40000)))];
  check("broken HTML is read in one pass (each under 300 ms)", slow.every((ms) => ms < 300), slow.join(" "));
  check("entity-encoded script stays text", !flat(parseHtml("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>")).includes('"tag":"script"'));
}

// ---------------------------------------------------------------- 2. addresses
const lib = await import("../platform-lib.mjs");
check("https address accepted, slash trimmed", lib.cleanAddress("https://client.com/").url === "https://client.com");
check("subfolder kept", lib.cleanAddress("https://client.com/blog/").url === "https://client.com/blog");
check("http refused", !!lib.cleanAddress("http://client.com").error);
check("http on this computer accepted", lib.cleanAddress("http://127.0.0.1:8080").url === "http://127.0.0.1:8080");
check("password refused", !!lib.cleanAddress("https://a:b@client.com").error);
check("query refused", !!lib.cleanAddress("https://client.com/?x=1").error);
check("not an address refused", !!lib.cleanAddress("client").error && !!lib.cleanAddress("javascript:alert(1)").error);
check("host check", lib.cleanHost("i0.wp.com") === "i0.wp.com" && lib.cleanHost("https://i0.wp.com") === "" && lib.cleanHost("a b") === "" && lib.cleanHost("*") === "");
check("platform list", lib.platformNames().includes("wordpress"));

// ---------------------------------------------------------------- 3. a stand-in WordPress
let wpOrigin = "";
const post = (id, slug, title, html, extra = {}) => ({
  id,
  date: `2026-02-0${id}T10:00:00`,
  date_gmt: `2026-02-0${id}T10:00:00`,
  slug,
  status: "publish",
  type: "post",
  link: `${wpOrigin}/${slug}/`,
  title: { rendered: title },
  content: { rendered: html, protected: false },
  excerpt: { rendered: `<p>Excerpt of ${slug}</p>`, protected: false },
  _embedded: { author: [{ id: 1, name: "Fixture Author" }], ...extra },
});
const posts = () => [
  { ...post(4, "locked-post", "Locked post", ""), content: { rendered: "", protected: true }, excerpt: { rendered: "", protected: true } },
  post(3, "third-post", "Third &amp; newest", `<h2>Heading in post</h2><p>Body of the third post.</p><script>window.pwned=1</script><p><a href="javascript:alert(1)">bad link</a> <a href="https://example.org/ok">good link</a></p><figure><img src="${wpOrigin}/wp-content/uploads/own.jpg" alt="Own picture" width="800" height="600"></figure><img src="https://cdn.fixture.test/other.jpg" alt="Other"><iframe src="https://example.org/embed"></iframe>`, {
    "wp:featuredmedia": [{ source_url: `${wpOrigin}/wp-content/uploads/featured.jpg`, alt_text: "Featured", media_details: { width: 1200, height: 800 } }],
  }),
  post(2, "second-post", "Second post", "<p>Body of the second post.</p><ul><li>One</li><li>Two</li></ul>"),
  post(1, "first-post", "First post", "<p>Body of the first post.</p>"),
];
const hits = [];
const wp = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  hits.push(url.pathname + url.search);
  const send = (status, body, headers = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(JSON.stringify(body));
  };
  if (url.pathname === "/wp-json/wp/v2/posts") {
    let rows = posts();
    const slug = url.searchParams.get("slug");
    if (slug) rows = rows.filter((p) => p.slug === slug);
    const per = Number(url.searchParams.get("per_page")) || 10;
    const page = Number(url.searchParams.get("page")) || 1;
    const pages = Math.max(1, Math.ceil(rows.length / per));
    if (page > pages) return send(400, { code: "rest_post_invalid_page_number" });
    return send(200, rows.slice((page - 1) * per, page * per), { "x-wp-total": String(rows.length), "x-wp-totalpages": String(pages) });
  }
  if (url.pathname === "/wp-json/wp/v2/pages") {
    const slug = url.searchParams.get("slug");
    return send(200, slug === "about" ? [{ ...post(9, "about", "About page", "<p>About body.</p>"), type: "page" }] : [], { "x-wp-total": "1", "x-wp-totalpages": "1" });
  }
  if (url.pathname.startsWith("/locked/")) return send(403, { code: "rest_forbidden" });
  if (url.pathname.startsWith("/html/")) {
    res.writeHead(200, { "content-type": "text/html" });
    return res.end("<html>not json</html>");
  }
  send(404, { code: "rest_no_route" });
});
const wpPort = await listen(wp);
wpOrigin = `http://127.0.0.1:${wpPort}`;

{
  const ok = await lib.checkWordpress(wpOrigin);
  check("check: answers", ok.ok && ok.total === 4 && ok.title.startsWith("Locked"), JSON.stringify(ok));
  check("check: other picture host found", JSON.stringify(ok.otherHosts) === JSON.stringify(["cdn.fixture.test"]), JSON.stringify(ok.otherHosts));
  check("check: 404 explained", (await lib.checkWordpress(`${wpOrigin}/nothing`)).error.includes("Permalinks"));
  check("check: 403 explained", (await lib.checkWordpress(`${wpOrigin}/locked`)).error.includes("refused"));
  check("check: not JSON explained", (await lib.checkWordpress(`${wpOrigin}/html`)).error.includes("not JSON") || (await lib.checkWordpress(`${wpOrigin}/html`)).error.includes("not found"));
  check("check: dead address explained", (await lib.checkWordpress("http://127.0.0.1:1")).error.includes("No answer"));
}

// ---------------------------------------------------------------- 4. a throwaway site
if (fs.existsSync(site)) {
  console.log(`sites/${NAME} already exists. Remove it first.`);
  process.exit(1);
}
const launch = path.join(root, "..", ".claude", "launch.json");
const launchBefore = fs.existsSync(launch) ? fs.readFileSync(launch, "utf8") : null;
let server = null;
try {
  let r = await run("new-site.mjs", "zz-nope-check", "--platform=drupal", "--no-install");
  check("unknown platform refused, no site made", r.status === 1 && !fs.existsSync(path.join(root, "sites", "zz-nope-check")), r.text);
  r = await run("new-site.mjs", "zz-nope-check", "--platform", "wordpress", "--no-install");
  check("platform flag without = refused", r.status === 1 && !fs.existsSync(path.join(root, "sites", "zz-nope-check")), r.text);

  r = await run("new-site.mjs", NAME, "--platform=wordpress", "--no-install");
  check("site made", r.status === 0 && r.text.includes("npm run platform"), r.text);
  const configFile = path.join(site, "site.config.json");
  const placeholdersFile = path.join(site, "placeholders.json");
  let config = readJson(configFile);
  check("config: platform recorded, hidden from search", config.platform === "wordpress" && config.wordpress?.url === "" && config.indexable === false, JSON.stringify(config));
  for (const f of ["lib/wordpress.ts", "lib/safe-html.ts", "components/SafeHtml.tsx", "lib/wordpress-sample.json", "components/WpContent.tsx", "components/WpPostList.tsx", "app/blog/page.tsx", "app/blog/[slug]/page.tsx", "app/blog/page/[n]/page.tsx"]) {
    check(`file copied: ${f}`, fs.existsSync(path.join(site, f)));
  }
  const openEntry = () => readJson(placeholdersFile).find((e) => e.id === "platform-wordpress-url");
  check("placeholder open", openEntry()?.status === "open", fs.readFileSync(placeholdersFile, "utf8"));

  r = await run("platform.mjs", NAME, "--add=wordpress");
  check("second platform refused", r.status === 1 && r.text.includes("already has a platform"), r.text);

  r = await run("platform.mjs", NAME);
  check("state: not connected", r.status === 0 && r.text.includes("Not connected"), r.text);
  r = await run("platform.mjs", NAME, "--check");
  check("check with no address exits 1", r.status === 1, r.text);

  r = await run("publish.mjs", NAME, "--confirm", "--dry-run");
  check("publish refused while not connected", r.status === 1 && r.text.includes("not connected to WordPress"), r.text);
  r = await run("handover.mjs", NAME, "--no-zip");
  check("handover refused while not connected", r.status === 1 && r.text.includes("not connected to WordPress"), r.text);

  r = await run("platform.mjs", NAME, "--url", "http://example.com");
  check("http address refused, not saved", r.status === 1 && readJson(configFile).wordpress.url === "", r.text);
  r = await run("platform.mjs", NAME, "--url", `${wpOrigin}/nothing`);
  check("address that is not WordPress refused, not saved", r.status === 1 && r.text.includes("Not saved") && readJson(configFile).wordpress.url === "", r.text);
  check("placeholder still open after refusals", openEntry()?.status === "open");

  r = await run("platform.mjs", NAME, "--url", `${wpOrigin}/`);
  config = readJson(configFile);
  check("address saved", r.status === 0 && config.wordpress.url === wpOrigin, r.text);
  check("other settings kept", config.indexable === false && config.comments === false && config.platform === "wordpress", JSON.stringify(config));
  check("other picture host named", r.text.includes("--image-host cdn.fixture.test"), r.text);
  check("placeholder resolved", openEntry()?.status === "resolved");

  r = await run("platform.mjs", NAME, "--image-host", "https://cdn.fixture.test/x");
  check("bad host refused", r.status === 1 && readJson(configFile).wordpress.imageHosts.length === 0, r.text);
  r = await run("platform.mjs", NAME, "--image-host", "cdn.fixture.test");
  check("host saved", r.status === 0 && JSON.stringify(readJson(configFile).wordpress.imageHosts) === '["cdn.fixture.test"]', r.text);
  r = await run("platform.mjs", NAME, "--check");
  check("check passes, host no longer missing", r.status === 0 && r.text.includes("4 published posts") && !r.text.includes("--image-host"), r.text);

  r = await run("publish.mjs", NAME, "--confirm", "--dry-run");
  check("publish refuses an address on this computer", r.status === 1 && r.text.includes("on this computer") && r.text.includes("QA"), r.text);
  check("an https address that answers is no problem", (await lib.platformProblem({ platform: "wordpress", wordpress: { url: "https://client.example" } }, NAME, { ask: false })) === "");

  // ---------------------------------------------------------------- 5. build and read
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
    check("build asked WordPress for posts", hits.some((h) => h.startsWith("/wp-json/wp/v2/posts")), hits.join(" "));
    check("build made the post pages", /\/blog\/third-post/.test(build.out) || build.out.includes("/blog/[slug]"), build.out.slice(-1500));

    const free = http.createServer();
    const port = await listen(free);
    await new Promise((resolve) => free.close(resolve));
    server = spawn(`npx next start -p ${port} -H 127.0.0.1`, { cwd: site, shell: true, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
    const base = `http://127.0.0.1:${port}`;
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
      const list = await page("/blog");
      check("/blog: 200 with the three titles", list.status === 200 && ["Third &amp; newest", "Second post", "First post"].every((t) => list.html.includes(t)), list.status);
      check("/blog: the post with a password is left out", !list.html.includes("Locked post"));
      check("the post with a password answers 404", (await page("/blog/locked-post")).status === 404);
      check("/blog: no sample note", !list.html.includes("not connected to WordPress"));
      check("/blog: one h1", (list.html.match(/<h1[\s>]/g) ?? []).length === 1);
      const csp = list.headers.get("content-security-policy") ?? "";
      const img = csp.split(";").find((part) => part.trim().startsWith("img-src")) ?? "";
      check("picture rule names WordPress and the extra host", img.includes(wpOrigin) && img.includes("https://cdn.fixture.test"), img);
      check("only the picture rule names them", !csp.replace(img, "").includes("127.0.0.1") && !csp.replace(img, "").includes("fixture.test"), csp);

      const one = await page("/blog/third-post");
      // Next.js writes its own inline scripts, so look for what the post tried to bring in.
      check("post: 200 with body text", one.status === 200 && one.html.includes("Body of the third post.") && one.html.includes("Heading in post"), one.status);
      check("post: script from WordPress gone", !one.html.includes("window.pwned"));
      check("post: javascript link gone, good link kept", !one.html.includes("javascript:alert") && one.html.includes("https://example.org/ok"));
      check("post: iframe gone", !/<iframe/i.test(one.html));
      check("post: pictures kept", one.html.includes("/wp-content/uploads/own.jpg") && one.html.includes("/wp-content/uploads/featured.jpg"));
      check("post: one h1, title decoded", (one.html.match(/<h1[\s>]/g) ?? []).length === 1 && one.html.includes("Third &amp; newest"));
      check("post: author shown", one.html.includes("Fixture Author"));

      check("unknown post: 404", (await page("/blog/no-such-post")).status === 404);
      const p1 = await page("/blog/page/1");
      check("/blog/page/1 sends to /blog", p1.status >= 300 && p1.status < 400 && (p1.headers.get("location") ?? "").endsWith("/blog"), `${p1.status} ${p1.headers.get("location")}`);
      check("/blog/page/9: 404", (await page("/blog/page/9")).status === 404);
      check("/blog/page/x: 404", (await page("/blog/page/x")).status === 404);
      check("home page still answers", (await page("/")).status === 200);
    }
  }

  r = await run("platform.mjs", NAME, "--clear");
  check("clear: address gone, placeholder open again", r.status === 0 && readJson(configFile).wordpress.url === "" && openEntry()?.status === "open", r.text);
  check("clear: picture hosts kept", readJson(configFile).wordpress.imageHosts.length === 1);
} finally {
  if (server?.pid) {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"]);
    else server.kill("SIGKILL");
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  wp.close();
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

console.log(`wordpress-check: ${passed} passed${failed ? `, ${failed} failed` : ""}`);
process.exit(failed ? 1 : 0);
