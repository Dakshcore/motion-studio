// The security check for one site. It reads the source, the build, the git history and the
// headers of the running production build, and says what it found, item by item.
//   npm run security -- <name>              build, serve on 127.0.0.1, check everything
//   npm run security -- <name> --no-build   use the build that is already there
//   npm run security -- <name> --no-audit   skip the dependency lookup (it needs the network)
//
// Each line is one of:
//   pass   checked and fine
//   FAIL   must be fixed before the site goes live
//   note   worth a look, does not fail the check
//   n/a    the site has nothing of that kind (no login, no database), so there is nothing to check
// A secret that is found is never printed: only the file, the line and the kind.
// The result is kept in sites/<name>/.studio-build/security.json. Exit code 1 on any FAIL.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import { buildDir, cleanEnv, git, killTree, lockPrint, readJson, root, siteDir, siteRoutes, validName, writeJson } from "./lib.mjs";

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--"));
if (!validName(name) || !fs.existsSync(path.join(siteDir(name), "package.json"))) {
  console.error("Give an existing site: npm run security -- <name> [--no-build] [--no-audit]");
  process.exit(1);
}
const dir = siteDir(name);
const rel = (file) => path.relative(dir, file).split(path.sep).join("/");

const results = [];
const add = (kind, item, text, detail = []) => results.push({ kind, item, text, detail });
const pass = (item, text) => add("pass", item, text);
const fail = (item, text, detail) => add("FAIL", item, text, detail);
const note = (item, text, detail) => add("note", item, text, detail);
const none = (item, text) => add("n/a", item, text);

// ---------- reading the site ----------
const SKIP = new Set(["node_modules", ".next", ".studio-build", ".vercel", "out", ".git"]);
const TEXT = /\.(tsx?|jsx?|mjs|cjs|json|css|md|mdx|html|txt|ya?ml|toml|svg)$/i;
const isEnv = (file) => /^\.env(\..+)?$/.test(path.basename(file));

function walk(start, keep = () => true) {
  const out = [];
  if (!fs.existsSync(start)) return out;
  for (const entry of fs.readdirSync(start, { withFileTypes: true })) {
    if (SKIP.has(entry.name) && (entry.name !== "out" || start === dir)) continue;
    const full = path.join(start, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, keep));
    else if (keep(full)) out.push(full);
  }
  return out;
}
const read = (file) => {
  try {
    return fs.statSync(file).size > 2 * 1024 * 1024 ? "" : fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
};

/** A code file without its comments, line numbers kept. A comment that only talks about a
    rate limit or a length check must not count as one. */
const bare = (file) =>
  read(file)
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ""))
    .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");

const all = walk(dir);
const source = all.filter((f) => TEXT.test(f) && !isEnv(f) && path.basename(f) !== "package-lock.json");
const code = source.filter((f) => /\.(tsx?|jsx?|mjs|cjs)$/.test(f));
const envFiles = all.filter((f) => isEnv(f) && path.basename(f) !== ".env.example");
const pkg = readJson(path.join(dir, "package.json"), {});
const deps = Object.keys(pkg.dependencies ?? {});

/** Every line of the given files that matches. Returns "file:line" strings. */
function grep(files, pattern) {
  const found = [];
  for (const file of files) {
    read(file)
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (pattern.test(line)) found.push(`${rel(file)}:${i + 1}`);
      });
  }
  return found;
}

const SECRETS = [
  ["a Stripe key", /\b[sr]k_(live|test)_[A-Za-z0-9]{16,}/],
  ["a Resend key", /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/],
  ["an AWS key", /\bAKIA[0-9A-Z]{16}\b/],
  ["a GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ["a Google key", /\bAIza[0-9A-Za-z_-]{35}/],
  ["a Slack token", /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
  ["an OpenAI or Anthropic key", /\bsk-(ant-|proj-)?[A-Za-z0-9_-]{32,}/],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["a signed token", /\beyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/],
  ["a value written next to a key, secret, token or password name", /(api[_-]?key|secret|token|passwd|password)["']?\s*[:=]\s*["'][A-Za-z0-9+/_\-.]{20,}["']/i],
];
const secretsIn = (text) => SECRETS.filter(([, pattern]) => pattern.test(text)).map(([kind]) => kind);

// ---------- 1. keys in the source ----------
{
  const found = [];
  for (const file of source) {
    read(file)
      .split(/\r?\n/)
      .forEach((line, i) => {
        for (const kind of secretsIn(line)) found.push(`${rel(file)}:${i + 1}  ${kind}`);
      });
  }
  if (found.length) fail("API keys", "A secret is written in the source. Move it to the host's environment settings and make a new key.", found);
  else pass("API keys", `No secret found in ${source.length} source files.`);
  const big = source.filter((f) => fs.statSync(f).size > 2 * 1024 * 1024).map(rel);
  if (big.length) note("API keys", "Too large to read (over 2 MB), so not checked.", big);
}

// ---------- 2. env files ----------
{
  const problems = [];
  const ignore = read(path.join(dir, ".gitignore"));
  if (!/^\.env/m.test(ignore)) problems.push(".gitignore has no .env line, so an env file could be committed by accident");
  for (const file of envFiles) {
    const tracked = git("ls-files", "--error-unmatch", path.relative(root, file)).status === 0;
    if (tracked) problems.push(`${rel(file)} is committed to git`);
  }
  const publicSecret = /NEXT_PUBLIC_[A-Z0-9_]*(SECRET|PASSWORD|PRIVATE|TOKEN|API_KEY|APIKEY)[A-Z0-9_]*/;
  const exposed = [...grep(source, publicSecret), ...grep(envFiles, publicSecret)];
  if (exposed.length) problems.push(`a NEXT_PUBLIC_ name that looks like a secret (everything NEXT_PUBLIC_ is sent to the browser): ${exposed.join(", ")}`);
  if (problems.length) fail(".env", "Env files are not safe.", problems);
  else pass(".env", envFiles.length ? `${envFiles.length} env file(s), none committed, none exposed by name.` : "No env file in the site, .gitignore blocks them, no secret-looking NEXT_PUBLIC_ name.");
}

// ---------- 3 to 5, 16, 17. admin, login, own data, database, passwords ----------
const AUTH = /^(next-auth|@auth\/|@clerk\/|lucia|better-auth|@supabase\/|firebase|iron-session|jose|jsonwebtoken|passport)/;
const DATA = /^(@prisma\/|prisma$|drizzle-orm|pg$|postgres$|mysql2?$|mongodb$|mongoose$|@supabase\/|firebase|@vercel\/(postgres|kv|blob)|@neondatabase\/|better-sqlite3|redis$|ioredis$|@upstash\/)/;
const HASH = /^(bcrypt|bcryptjs|argon2|@node-rs\/(argon2|bcrypt)|scrypt-js)/;
const authDeps = deps.filter((d) => AUTH.test(d));
const dataDeps = deps.filter((d) => DATA.test(d));
const routes = siteRoutes(dir);
{
  const hidden = routes.filter((r) => /(^|\/)(admin|dashboard|internal|private|manage|backoffice)(\/|$)/i.test(r));
  if (!hidden.length) none("Admin routes", `No admin or dashboard page among the ${routes.length} page(s).`);
  else if (!authDeps.length) fail("Admin routes", "There is an admin-looking page and no login package. Anyone with the address can open it.", hidden);
  else note("Admin routes", "There is an admin-looking page. Check by hand that it refuses a visitor who is not signed in.", hidden);

  if (!authDeps.length) {
    none("Login", "No login package, so the site has no accounts.");
    none("Own data", "No accounts, so there is no per-user data to keep apart.");
  } else {
    note("Login", `Login package found (${authDeps.join(", ")}). A script cannot judge it: check sessions, sign-out and password reset by hand.`);
    note("Own data", "With accounts, every server function and route must check who is asking before it reads or writes. Check by hand.");
  }

  if (!dataDeps.length) none("Database", "No database package.");
  else note("Database", `Database package found (${dataDeps.join(", ")}). Check by hand: the connection string is server-only, queries use parameters, and row-level rules are on.`);

  const weak = grep(code, /(createHash\(\s*["'](md5|sha1|sha256)["']\s*\).*pass|pass.*createHash\(\s*["'](md5|sha1|sha256)["'])/i);
  if (weak.length) fail("Passwords", "A password is hashed with a fast hash. Use bcrypt or argon2.", weak);
  else if (!authDeps.length && !grep(code, /type=["']password["']/).length) none("Passwords", "No password field and no login, so no password is stored.");
  else if (deps.some((d) => HASH.test(d)) || authDeps.length) note("Passwords", "The site handles passwords. Check by hand that only a slow hash (bcrypt, argon2) is stored, or that the login service stores them.");
  else fail("Passwords", "There is a password field and no hashing or login package.", grep(code, /type=["']password["']/));
}

// ---------- 6, 7. forms and XSS ----------
const serverFiles = code.filter((f) => /^\s*["']use server["']/m.test(read(f)) || /[\\/]route\.(ts|tsx|js|mjs)$/.test(f));
const inApp = (f) => /^(app|components|src|lib)\//.test(rel(f));
{
  const forms = grep(code.filter(inApp), /<form\b/);
  if (!forms.length) none("Forms", "No form in the site's pages.");
  else {
    const outside = grep(code.filter(inApp), /<form[^>]*action=["']https?:/);
    // Input counts as checked only when it is cut to a length or run through a schema.
    const unchecked = serverFiles.filter((f) => !/\.slice\(\s*0\s*,|\.substring\(\s*0\s*,|safeParse\(|(?<!JSON)\.parse\(/.test(bare(f))).map(rel);
    if (outside.length) fail("Forms", "A form posts straight to another site.", outside);
    else if (unchecked.length) fail("Forms", "A server file takes input and never checks its length or shape.", unchecked);
    else pass("Forms", `${forms.length} form(s). Every server file cuts its input to a length or checks it with a schema. Whether every field is covered is not judged.`);
  }

  const risky = grep(code, /dangerouslySetInnerHTML|\.innerHTML\s*=|\.outerHTML\s*=|\binsertAdjacentHTML\(|\beval\(|new Function\(|document\.write\(/);
  if (risky.length) fail("XSS", "Text is put into the page as HTML or run as code. Use React text, which escapes it.", risky);
  else pass("XSS", `No raw HTML or eval in ${code.length} code files. React escapes everything else.`);
}

// ---------- 8 to 10. rate limit, endpoints, CORS ----------
{
  if (!serverFiles.length) {
    none("Rate limit", "No server function and no API route, so nothing can be flooded.");
    none("Endpoints", "The site is static: it has no endpoint of its own.");
  } else {
    // A real call to a limiter, and before the first thing that sends or stores.
    const LIMIT_CALL = /(?<!function\s+)\b(limited|rateLimit|ratelimit|limiter)(\.\w+)?\s*\(/i;
    const SENDS = /\bfetch\s*\(|\.send(Mail)?\s*\(|\.create\s*\(|\.insert\w*\s*\(/;
    const open = serverFiles
      .filter((f) => {
        const text = bare(f);
        const at = text.search(LIMIT_CALL);
        const sends = text.search(SENDS);
        return at < 0 || (sends >= 0 && sends < at);
      })
      .map(rel);
    if (open.length) fail("Rate limit", "A server file has no rate limit, or sends before it checks one.", open);
    else pass("Rate limit", `${serverFiles.length} server file(s), each with a rate limit. An in-memory limit is weak on a host that runs many copies.`);
    const leaky = [];
    // Any use of an error's own text outside a console line. It may be returned many lines later.
    const ERROR_TEXT = /\.stack\b|\b(e|err|error)\.message\b|String\(\s*(e|err|error)\b|JSON\.stringify\(\s*(e|err|error)\b/;
    for (const f of serverFiles) {
      bare(f)
        .split(/\r?\n/)
        .forEach((line, i) => {
          if (!/\bconsole\./.test(line) && ERROR_TEXT.test(line)) leaky.push(`${rel(f)}:${i + 1}`);
        });
    }
    if (leaky.length) fail("Endpoints", "A server file reads an error's own text outside a log line, so it may reach the visitor.", leaky);
    else pass("Endpoints", `${serverFiles.length} server file(s): ${serverFiles.map(rel).join(", ")}. None returns internal error text.`);
  }

  const cors = grep(code, /Access-Control-Allow-Origin["']?\s*[,:]\s*["']\*/i);
  if (cors.length) fail("CORS", "The site lets every other website call it.", cors);
  else pass("CORS", "No rule opens the site to other websites.");
}

// ---------- 12. debug ----------
const configFile = ["next.config.ts", "next.config.mjs", "next.config.js"].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
const config = configFile ? read(configFile) : "";

// ---------- build and serve ----------
const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

let live = null; // { status(path), headers }
let server = null;
let serveError = "";
try {
  const next = createRequire(path.join(dir, "package.json")).resolve("next/dist/bin/next");
  const env = cleanEnv();
  if (!args.includes("--no-build")) {
    const made = spawnSync(process.execPath, [next, "build"], { cwd: dir, env, encoding: "utf8", windowsHide: true });
    if (made.status !== 0) {
      const tail = (made.stderr || made.stdout || "").trim().slice(-400);
      throw new Error(`The production build failed: ${secretsIn(tail).length ? "(output not shown: it holds something shaped like a key)" : tail}`);
    }
  }
  const port = await freePort();
  server = spawn(process.execPath, [next, "start", "-p", String(port), "-H", "127.0.0.1"], { cwd: dir, env, stdio: "ignore", windowsHide: true });
  const base = `http://127.0.0.1:${port}`;
  const end = Date.now() + 60000;
  let home = null;
  while (Date.now() < end && !home) {
    try {
      home = await fetch(base + "/");
    } catch {
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  if (!home) throw new Error("The production server did not start.");
  live = { headers: home.headers, status: async (p) => (await fetch(base + p, { redirect: "manual" })).status };

  // ---------- 11. headers ----------
  const want = [
    ["content-security-policy", /default-src/],
    ["x-content-type-options", /nosniff/i],
    ["referrer-policy", /./],
    ["strict-transport-security", /max-age=\d{7,}/],
    ["permissions-policy", /./],
  ];
  const missing = want.filter(([key, shape]) => !shape.test(home.headers.get(key) ?? "")).map(([key]) => key);
  const cspValue = home.headers.get("content-security-policy") ?? "";
  if (!/frame-ancestors/.test(cspValue) && !home.headers.get("x-frame-options")) missing.push("frame-ancestors or x-frame-options");
  if (home.headers.get("x-powered-by")) missing.push("x-powered-by is sent (set poweredByHeader: false)");
  if (missing.length) fail("Headers", "The page is served without these security headers.", missing);
  else pass("Headers", "The page is served with a content policy, nosniff, a referrer policy, HSTS, a permissions policy and a framing ban.");
  if (/script-src[^;]*'unsafe-eval'/.test(cspValue)) fail("Headers", "The content policy allows eval in production.");

  // ---------- 15. exposed files ----------
  const probes = ["/.env", "/.env.local", "/.git/config", "/brief.md", "/site.config.json", "/package.json", "/review.json", "/placeholders.json", "/next.config.ts", "/.studio-build/qa/report.json"];
  const open = [];
  for (const p of probes) if ((await live.status(p)) === 200) open.push(`${p} answers 200`);
  const risky = walk(path.join(dir, "public"), (f) => /(^\.env|\.(pem|key|p12|pfx|sql|sqlite|db|bak|log|zip|tar|gz|map|psd|ai)$|^\.DS_Store$|^Thumbs\.db$)/i.test(path.basename(f))).map(rel);
  if (open.length || risky.length) fail("Files", "A file that should be private can be downloaded.", [...open, ...risky.map((f) => `${f} is in public/`)]);
  else pass("Files", `${probes.length} private addresses all refused, and public/ holds nothing risky.`);
} catch (e) {
  serveError = String(e.message || e).slice(0, 500);
  fail("Headers", `Could not check the running site: ${serveError}`);
  fail("Files", "Not checked, because the site did not run.");
} finally {
  if (server) killTree(server.pid);
}

// ---------- 12. debug (needs the build) ----------
{
  const problems = [];
  if (/productionBrowserSourceMaps\s*:\s*true/.test(config)) problems.push("next.config turns on source maps for the browser");
  const staticDir = path.join(dir, ".next", "static");
  const built = fs.existsSync(staticDir) ? fs.readdirSync(staticDir, { recursive: true }).map(String) : [];
  const mapCount = built.filter((f) => f.endsWith(".map")).length;
  if (mapCount) problems.push(`${mapCount} source map file(s) in the build that browsers can fetch`);
  // Secrets from env files or by shape inside what the browser downloads.
  const values = envFiles
    .flatMap((f) => read(f).split(/\r?\n/))
    .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*["']?(.+?)["']?\s*$/))
    .filter((m) => m && !m[1].startsWith("NEXT_PUBLIC_") && m[2].length >= 12);
  let leaked = 0;
  let shaped = 0;
  for (const file of built.filter((f) => /\.(js|css|html|json)$/.test(f))) {
    const text = read(path.join(staticDir, file));
    if (values.some((m) => text.includes(m[2]))) leaked++;
    if (SECRETS.slice(0, 8).some(([, pattern]) => pattern.test(text))) shaped++;
  }
  if (leaked) problems.push(`${leaked} file(s) sent to the browser hold a value from an env file`);
  if (shaped) problems.push(`${shaped} file(s) sent to the browser hold something shaped like a key`);
  if (problems.length) fail("Debug off", "The production build gives away more than it should.", problems);
  else if (!built.length) note("Debug off", "No build found, so the browser files were not read.");
  else pass("Debug off", `No source maps and no secret in the ${built.length} files the browser downloads.`);
  const logs = grep(code.filter(inApp), /console\.(log|debug)\(/);
  if (logs.length) note("Debug off", "console.log is left in the site's pages.", logs);
}

// ---------- 13, 14. updates and clean up ----------
let audited = false;
if (args.includes("--no-audit")) note("Updates", "Skipped (--no-audit).");
else {
  const run = spawnSync("npm", ["audit", "--omit=dev", "--json", "-w", `sites/${name}`], { cwd: root, encoding: "utf8", shell: true, windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
  let report = null;
  try {
    report = JSON.parse(run.stdout);
  } catch {}
  const counts = report?.metadata?.vulnerabilities;
  if (!counts) note("Updates", "The dependency lookup could not run (it needs the network). Not checked.");
  else {
    audited = true;
    const named = Object.values(report.vulnerabilities ?? {})
      .filter((v) => ["high", "critical"].includes(v.severity))
      .map((v) => `${v.name} (${v.severity})`);
    const line = `critical ${counts.critical}, high ${counts.high}, moderate ${counts.moderate}, low ${counts.low}`;
    if (counts.critical + counts.high > 0) fail("Updates", `Packages with known serious holes: ${line}. Run npm audit for the fix.`, named);
    else if (counts.moderate + counts.low > 0) note("Updates", `No serious hole. Lesser ones: ${line}.`);
    else pass("Updates", "npm audit reports no known hole in the packages the site ships.");
  }
}
{
  const implicit = new Set(["next", "react", "react-dom"]);
  const text = code.map(read).join("\n");
  const unused = deps.filter((d) => !implicit.has(d) && !new RegExp(`["']${d.replace(/[/\\^$*+?.()|[\]{}]/g, "\\$&")}(/[^"']*)?["']`).test(text));
  if (unused.length) note("Clean up", "Packages listed and never imported. Remove them if no block needs them.", unused);
  else pass("Clean up", `All ${deps.length} listed packages are imported somewhere.`);
}

// ---------- 18. git history ----------
{
  const site = `sites/${name}`;
  const log = git("log", "--all", "-p", "--no-color", "--unified=0", "--", site);
  if (log.status !== 0) note("Git", "The git history could not be read. Not checked.");
  else {
    const found = new Set();
    let file = "";
    for (const line of log.stdout.split(/\r?\n/)) {
      if (line.startsWith("+++ b/")) file = line.slice(6);
      else if (line.startsWith("+") && !line.startsWith("+++") && !/package-lock\.json$/.test(file)) {
        for (const kind of secretsIn(line)) found.add(`${file}  ${kind}`);
      }
    }
    const everEnv = git("log", "--all", "--name-only", "--pretty=format:", "--", site)
      .stdout.split(/\r?\n/)
      .filter((f) => /(^|\/)\.env(\.(?!example$)[^/]+)?$/.test(f));
    for (const f of new Set(everEnv)) found.add(`${f}  an env file was committed at some point`);
    if (found.size) fail("Git", "The history holds a secret. Deleting the file is not enough: make a new key, because the old one stays in the history.", [...found]);
    else pass("Git", "No secret and no env file in any commit that touched this site.");
  }
}

// ---------- 19. the report ----------
const ORDER = ["API keys", ".env", "Admin routes", "Login", "Own data", "Forms", "XSS", "Rate limit", "Endpoints", "CORS", "Headers", "Debug off", "Updates", "Clean up", "Files", "Database", "Passwords", "Git"];
results.sort((a, b) => ORDER.indexOf(a.item) - ORDER.indexOf(b.item));
for (const r of results) {
  console.log(`${r.kind.padEnd(4)}  ${r.item.padEnd(13)} ${r.text}`);
  for (const d of r.detail) console.log(`${" ".repeat(20)}${d}`);
}
const count = (kind) => results.filter((r) => r.kind === kind).length;
const ok = count("FAIL") === 0;
// A site that has never been built by the studio or run through QA has no build folder yet.
fs.mkdirSync(buildDir(name), { recursive: true });
writeJson(path.join(buildDir(name), "security.json"), { site: name, checked: new Date().toISOString(), pass: ok, audit: audited, lock: lockPrint(name), results });
console.log(`\n${count("pass")} pass, ${count("FAIL")} fail, ${count("note")} note, ${count("n/a")} not applicable`);
console.log(`Security check: ${ok ? "pass" : "FAIL"}`);
process.exit(ok ? 0 : 1);
