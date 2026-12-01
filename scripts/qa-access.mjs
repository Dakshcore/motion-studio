// The accessibility part of the QA gate (scripts/qa-check.mjs): a scan with axe-core and, on
// the desktop passes, a walk through the page with the Tab key. It runs after the picture of
// the pass is taken, so nothing here can change a screenshot.
//
// axe-core is Deque's engine (MPL-2.0). It is used as a package, unchanged. An automatic scan
// finds only part of the accessibility faults of a page: a clean scan is not a clean page.
import fs from "node:fs";
import { createRequire } from "node:module";

// The WCAG levels the scan fails on. "best-practice" rules run too, as notes only.
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const MAX_STOPS = 80;

let axeSource = null;
/** The axe-core engine as text, or "" when the package is not installed. */
function axeCode() {
  if (axeSource === null) {
    try {
      axeSource = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
    } catch {
      axeSource = "";
    }
  }
  return axeSource;
}

/* Runs in the page: the scan, cut down to what the report keeps. */
async function scanAxe(tags) {
  const res = await window.axe.run(document, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations"] });
  return res.violations.map((v) => {
    const first = v.nodes[0];
    const where = typeof first?.target?.[0] === "string" ? first.target[0] : "";
    let owner = null;
    try {
      owner = where ? document.querySelector(where)?.closest("[data-block]") : null;
    } catch {}
    return {
      id: v.id,
      impact: v.impact || "minor",
      wcag: v.tags.some((t) => /^wcag\d/.test(t)),
      help: v.help,
      count: v.nodes.length,
      block: owner ? owner.dataset.block : "page",
      where: where.slice(0, 120),
      html: (first?.html || "").replace(/\s+/g, " ").slice(0, 140),
    };
  });
}

/* Runs in the page, before the Tab walk. It ends transitions (a style read on a paused clock
   would give the start of one) and keeps how every focusable element looks without focus. */
function focusBefore() {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync("*,*::before,*::after{transition:none!important;animation:none!important}");
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  window.__qaLook = (el) => {
    const c = getComputedStyle(el);
    // No outline values here: a browser changes outline-offset on focus even when no outline
    // is drawn. focusNow checks for a drawn outline by itself.
    return [c.boxShadow, c.backgroundColor, c.backgroundImage, c.borderColor, c.borderWidth, c.color, c.textDecorationLine, c.textDecorationColor, c.opacity, c.transform, c.filter].join("|");
  };
  window.__qaPlain = new Map();
  for (const el of document.querySelectorAll("a[href], button, input, select, textarea, summary, [tabindex]")) window.__qaPlain.set(el, window.__qaLook(el));
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  window.__qaStops = [];
}

/* Runs in the page after each Tab: what has the focus and whether it shows. */
function focusNow() {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return { end: true };
  const stops = window.__qaStops;
  const again = stops.includes(el);
  const stuck = stops[stops.length - 1] === el;
  stops.push(el);
  const r = el.getBoundingClientRect();
  const c = getComputedStyle(el);
  const plain = window.__qaPlain.get(el);
  const outlined = c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0;
  const owner = el.closest("[data-block]");
  const name = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("name") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 50);
  return {
    end: false,
    again,
    stuck,
    tag: el.tagName.toLowerCase(),
    name,
    block: owner ? owner.dataset.block : "page",
    shown: r.width > 0 && r.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    ring: plain === undefined || outlined || window.__qaLook(el) !== plain,
  };
}

/**
 * The accessibility checks of one pass. `mode` is "fail", "note" or "off" (qa.a11y in
 * studio/build-config.json). Returns `a11y` (every violation the scan found), `faults` (the
 * ones that fail the gate: WCAG rules of impact serious or critical, in "fail" mode) and
 * `notes` (advice, in the shape of the design notes).
 */
export async function checkAccess(page, pass, mode) {
  const faults = [];
  const notes = [];
  if (mode === "off") return { a11y: [], faults, notes };
  const note = (kind, block, text) => {
    if (notes.filter((n) => n.kind === kind).length < 5) notes.push({ kind, block, text });
  };
  // The page clock is paused and axe-core waits on timers: run the clock until it is done.
  const pump = async (promise) => {
    let done = false;
    const settled = promise.finally(() => (done = true));
    settled.catch(() => {});
    for (let n = 0; n < 600 && !done; n++) {
      await page.clock.runFor(100).catch(() => {});
      await page.waitForTimeout(20);
    }
    if (!done) throw new Error("the scan did not end");
    return settled;
  };

  let a11y = [];
  const code = axeCode();
  if (!code) {
    note("notes-error", "page", "the accessibility scan did not run: axe-core is not installed (run npm install in the studio folder)");
  } else {
    // Evaluated, not added as a script tag: a site's content policy allows only its own scripts.
    await page.evaluate(code + "\n;undefined");
    a11y = await pump(page.evaluate(scanAxe, AXE_TAGS));
    for (const v of a11y) {
      const text = `accessibility: ${v.help} (${v.id}, ${v.impact}, ${v.count} ${v.count === 1 ? "element" : "elements"}): ${v.html || v.where}`;
      if (mode === "fail" && v.wcag && (v.impact === "critical" || v.impact === "serious")) faults.push({ kind: "a11y", block: v.block, text });
      else note("a11y", v.block, text);
    }
  }

  if (pass.id.startsWith("desktop")) {
    await page.evaluate(focusBefore);
    let stops = 0;
    for (; stops < MAX_STOPS; stops++) {
      await page.keyboard.press("Tab");
      const f = await page.evaluate(focusNow);
      if (f.end || (f.again && !f.stuck)) break;
      const what = `<${f.tag}> ${JSON.stringify(f.name)}`;
      if (f.stuck) {
        note("focus-trap", f.block, `the Tab key does not leave ${what}`);
        break;
      }
      if (!f.shown) note("focus-hidden", f.block, `the Tab key lands on something that cannot be seen: ${what}`);
      else if (!f.ring) note("focus-ring", f.block, `nothing shows that the keyboard focus is on ${what}`);
    }
    if (stops === MAX_STOPS) note("focus-long", "page", `the Tab walk was stopped after ${MAX_STOPS} stops; the rest of the page was not walked`);
  }
  return { a11y, faults, notes };
}
