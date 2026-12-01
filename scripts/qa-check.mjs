// The QA gate: loads a page in four ways and fails on the faults a person would see first.
//   npm run qa -- <name>              build the site, serve it on a free port, check it
//   npm run qa -- <name> --no-build   check the build that is already there
//   node scripts/qa-check.mjs --url <url> --out <folder> [--routes /a,/b]   check any address
//
// A site with more than one page: every page with a fixed address (app/**/page.tsx, no
// [dynamic] part) gets the same four passes. The home page's results are "passes" in the
// report, as before. The other pages are under "pages", with their screenshots in
// qa/pages/<slug>/. "qa.maxRoutes" in studio/build-config.json limits how many are checked.
//
// Four passes: desktop 1440x900 and iPhone 13, each with motion on and with reduced motion.
// Each pass scrolls the whole page in steps. Page time is paused and stepped by the gate, so
// two runs on an unchanged site give the same screenshots. A pass fails on:
//   - an uncaught error in the page,
//   - more than 2px of sideways overflow,
//   - with reduced motion: an h1, h2 or [data-final] element that is hidden.
// Console errors and failed requests are written down but do not fail it.
// Each pass also lists design notes (small text, empty stretches, thin cards, long lines,
// small tap targets, heading count, low contrast on flat colour, a long h1, and signs of a
// machine-made page: em dashes, hype words, emoji, gradient text, identical icon cards).
// They are advice: they never fail the gate.
// The passes named in "look.passes" of studio/build-config.json are also cut into picture
// tiles (qa/look/) that a person or the build agent can open one at a time.
// Output: one full-page screenshot per pass and report.json. Exit code 1 on failure.
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { createRequire } from "node:module";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { checkAccess } from "./qa-access.mjs";
import { buildDir, cleanEnv, killTree, lockPrint, readJson, root, siteDir, siteRoutes, validName, writeJson } from "./lib.mjs";

const MAX_OVERFLOW = 2;
// Page time given to one-shot animations to finish before the screenshot.
const SETTLE_MS = 4000;
// Page time given to the frozen blocks to draw their fixed frame.
const FREEZE_MS = 800;
// The settle runs in steps of this much page time and ends early once the page's DOM has
// not changed for two steps in a row.
const SETTLE_STEP = 500;

/** The "qa" key of studio/build-config.json: the per-pass limit and how many passes run at once. */
function qaConfig() {
  const file = (readJson(path.join(root, "studio", "build-config.json"), {}) ?? {}).qa ?? {};
  const num = (v, fallback) => (Number.isFinite(v) && v > 0 ? v : fallback);
  // a11y: "fail" (a serious WCAG fault fails the gate), "note" (advice only) or "off".
  const a11y = ["fail", "note", "off"].includes(file.a11y) ? file.a11y : "fail";
  return { maxPassSeconds: num(file.maxPassSeconds, 300), parallel: Math.min(4, Math.round(num(file.parallel, 4))), maxRoutes: Math.round(num(file.maxRoutes, 8)), a11y };
}

/** The "look" key of studio/build-config.json: which passes are cut into tiles, and how many. */
export function lookConfig() {
  const file = (readJson(path.join(root, "studio", "build-config.json"), {}) ?? {}).look ?? {};
  const passes = Array.isArray(file.passes) ? file.passes.filter((p) => typeof p === "string") : ["desktop-motion", "iphone13-motion"];
  return { auto: file.auto !== false, passes, maxTiles: Number.isFinite(file.maxTiles) && file.maxTiles > 0 ? Math.round(file.maxTiles) : 10 };
}

/* Runs in the page. Lists the headings and [data-final] elements a visitor cannot see. */
function findHidden() {
  const clipped = (el) => {
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const clip = getComputedStyle(node).clipPath;
      if (clip.startsWith("inset(") && /(^|[\s(])100%/.test(clip)) return true;
    }
    return false;
  };
  const out = [];
  for (const el of document.querySelectorAll("h1, h2, [data-final]")) {
    const rect = el.getBoundingClientRect();
    const shown = el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
    let why = "";
    if (!shown) why = "display, visibility or opacity hides it";
    else if (rect.width === 0 || rect.height === 0) why = "it has no size";
    else if (clipped(el)) why = "a clip-path covers it";
    if (why) {
      const owner = el.closest("[data-block]");
      out.push({ tag: el.tagName.toLowerCase(), text: (el.textContent || "").trim().slice(0, 80), why, block: owner ? owner.dataset.block : "page" });
    }
  }
  return out;
}

/* Runs in the page. The innermost elements that stick out past the side of the page. */
function findWide(limit) {
  const width = document.documentElement.clientWidth;
  const wide = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && (r.right > width + limit || r.left < -limit);
  };
  const out = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (!wide(el) || [...el.children].some(wide)) continue;
    const owner = el.closest("[data-block]");
    const r = el.getBoundingClientRect();
    out.push({ tag: el.tagName.toLowerCase(), cls: String(el.className?.baseVal ?? el.className ?? "").slice(0, 60), width: Math.round(r.width), block: owner ? owner.dataset.block : "page" });
    if (out.length >= 5) break;
  }
  return out;
}

/* Runs in the page. Where each block sits, in percent of the whole page. */
function findBlocks() {
  const d = document.documentElement;
  const W = d.scrollWidth || 1;
  const H = d.scrollHeight || 1;
  const pct = (n, of) => Math.round((n / of) * 10000) / 100;
  const out = [];
  for (const el of document.querySelectorAll("[data-block]")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    // The percentages place the box on a picture of any size. "px" is the same box in CSS
    // pixels with the page width: the visual check cuts by it, because a percentage with
    // two decimals is a step of nearly 2 px on a tall phone page, and the same block would
    // be cut 1 or 2 px apart once the page height changed.
    out.push({ block: el.dataset.block, x: pct(r.left + scrollX, W), y: pct(r.top + scrollY, H), w: pct(r.width, W), h: pct(r.height, H), px: { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, page: W } });
  }
  return out;
}

/* Runs in the page. Design notes: things that are not broken but look weak. Advice only.
   Measured at the top of the page, after everything has settled. */
function findDesign(phone) {
  const vh = window.innerHeight;
  const vw = document.documentElement.clientWidth;
  const out = [];
  const add = (kind, el, text) => {
    const owner = el?.closest?.("[data-block]");
    if (out.filter((o) => o.kind === kind).length < 5) out.push({ kind, block: owner ? owner.dataset.block : "page", text });
  };
  const seen = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const quote = (el) => JSON.stringify((el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 50));
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left, right: r.right, width: r.width, height: r.height };
  };

  const h1 = [...document.querySelectorAll("h1")].filter(seen).length;
  if (h1 !== 1) out.push({ kind: "headings", block: "page", text: "the page has " + h1 + " h1 headings; it should have one" });

  // A hero that misses its screen: the page opens and its h1 is not on it.
  const firstH1 = [...document.querySelectorAll("h1")].find(seen);
  if (firstH1 && box(firstH1).top >= vh) add("hero-fold", firstH1, "the h1 starts below the first screen" + (phone ? " of a phone" : "") + ": " + quote(firstH1));

  // iOS Safari zooms the page when a field with text under 16px gets the focus.
  if (phone) {
    for (const el of document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=submit]):not([type=button]), select, textarea")) {
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (seen(el) && size < 16) add("input-zoom", el, "a field with " + Math.round(size * 10) / 10 + "px text makes an iPhone zoom in when it is tapped (use 16px or more): <" + el.tagName.toLowerCase() + "> " + JSON.stringify(el.getAttribute("name") || el.getAttribute("placeholder") || ""));
    }
  }

  // Every element that holds text of its own, and every picture-like element.
  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const done = new Set();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || done.has(el) || !node.nodeValue.trim() || el.closest("script, style, noscript")) continue;
    done.add(el);
    if (!seen(el)) continue;
    const b = box(el);
    if (b.width > 0 && b.height > 0) texts.push({ el, b, size: parseFloat(getComputedStyle(el).fontSize) });
  }
  const media = [...document.querySelectorAll("img, svg, video, canvas, picture")]
    .filter(seen)
    .map((el) => ({ el, b: box(el) }))
    .filter((m) => m.b.width > 24 && m.b.height > 24);

  const small = new Set();
  for (const t of texts) {
    if (t.size >= 12 || small.has(t.size + t.el.tagName)) continue;
    small.add(t.size + t.el.tagName);
    add("small-text", t.el, "text at " + Math.round(t.size * 10) / 10 + "px is hard to read" + (phone ? " on a phone" : "") + ": <" + t.el.tagName.toLowerCase() + "> " + quote(t.el));
  }

  for (const t of texts) {
    if (!/^(P|LI|BLOCKQUOTE|DD)$/.test(t.el.tagName)) continue;
    const chars = (t.el.textContent || "").trim().length;
    const line = parseFloat(getComputedStyle(t.el).lineHeight) || t.size * 1.2;
    const rows = Math.max(1, Math.round(t.b.height / line));
    if (rows >= 2 && chars / rows > 95) add("long-lines", t.el, "lines of about " + Math.round(chars / rows) + " characters are tiring to read (aim for 45 to 80): " + quote(t.el));
  }

  if (phone) {
    for (const el of document.querySelectorAll("a[href], button")) {
      if (!seen(el)) continue;
      const parent = el.parentElement;
      const inline = parent && /^(P|LI|SPAN|EM|STRONG)$/.test(parent.tagName) && (parent.textContent || "").trim().length > (el.textContent || "").trim().length + 4;
      const r = el.getBoundingClientRect();
      if (inline || r.width === 0 || r.height === 0 || r.height >= 40) continue;
      add("tap-target", el, "a tap target only " + Math.round(r.height) + "px tall is hard to hit with a thumb (aim for 44): " + quote(el));
    }
  }

  // Signs of a page that was assembled, not designed. Read from the text and the computed
  // styles only. The lists come from scroll-craft's refuse list and unslop's signs (see
  // AGENTS.md, "Design defaults").
  const hype = /\b(elevate[sd]?|seamless(ly)?|unleash(es|ed)?|supercharged?|revolutioni[sz](e|es|ed|ing)|next-gen)\b/i;
  const emoji = /\p{Emoji_Presentation}/u;
  for (const t of texts) {
    const own = [...t.el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(" ");
    if (own.includes("—")) add("em-dash", t.el, "an em dash in the copy reads as machine-written (use a comma, a colon or a full stop): " + quote(t.el));
    const word = own.match(hype);
    if (word) add("hype-word", t.el, 'the word "' + word[0] + '" says nothing about the client (say what the thing does): ' + quote(t.el));
    if (emoji.test(own)) add("emoji", t.el, "an emoji in the copy (use a lucide icon, or nothing): " + quote(t.el));
    const st = getComputedStyle(t.el);
    if ((st.webkitBackgroundClip === "text" || st.backgroundClip === "text") && st.backgroundImage.includes("gradient")) add("gradient-text", t.el, "gradient text (use one solid colour): " + quote(t.el));
  }

  const head = [...document.querySelectorAll("h1")].find(seen);
  if (head) {
    const st = getComputedStyle(head);
    const rows = Math.round(head.getBoundingClientRect().height / (parseFloat(st.lineHeight) || parseFloat(st.fontSize) * 1.2));
    const most = phone ? 4 : 3;
    if (rows > most) add("headline", head, "the h1 runs to " + rows + " lines" + (phone ? " on a phone" : "") + " (aim for " + most + " or fewer: shorter words or smaller type): " + quote(head));
  }

  // Three or more siblings that are each one small icon, one heading and one paragraph.
  const iconCard = (el) => {
    const icons = [...el.querySelectorAll("svg, img")].filter((m) => {
      const r = m.getBoundingClientRect();
      return r.width > 0 && r.width <= 64 && r.height <= 64;
    });
    return icons.length === 1 && el.querySelectorAll("h2, h3, h4").length === 1 && el.querySelectorAll("p").length === 1;
  };
  for (const parent of document.body.querySelectorAll("ul, ol, div, section")) {
    const kids = [...parent.children].filter(seen);
    if (kids.length >= 3 && kids.every(iconCard)) add("same-cards", parent, kids.length + " identical icon, heading and text cards in a row are the most common machine-made layout (vary the sizes, or drop the icons): " + quote(kids[0]));
  }

  // Contrast of text on a flat colour. Text over a picture, a canvas, a gradient or anything
  // see-through is left out: its ground cannot be read from the styles.
  const dot = document.createElement("canvas");
  dot.width = dot.height = 1;
  const ink = dot.getContext("2d", { willReadFrequently: true });
  const known = new Map();
  const rgba = (colour) => {
    if (!known.has(colour)) {
      ink.clearRect(0, 0, 1, 1);
      ink.fillStyle = "#000";
      ink.fillStyle = colour;
      ink.fillRect(0, 0, 1, 1);
      const d = ink.getImageData(0, 0, 1, 1).data;
      known.set(colour, [d[0], d[1], d[2], d[3] / 255]);
    }
    return known.get(colour);
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const light = (c) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const pairs = new Set();
  for (const t of texts) {
    const st = getComputedStyle(t.el);
    const fg = rgba(st.color);
    if (fg[3] === 0 || st.mixBlendMode !== "normal" || st.textShadow !== "none") continue;
    if (media.some((m) => !t.el.contains(m.el) && m.b.left < t.b.right && m.b.right > t.b.left && m.b.top < t.b.bottom && m.b.bottom > t.b.top)) continue;
    const layers = [];
    let flat = true;
    for (let el = t.el; el; el = el.parentElement) {
      const s = getComputedStyle(el);
      if (s.backgroundImage !== "none" || parseFloat(s.opacity) < 1 || s.backdropFilter !== "none" || (el !== t.el && /^(fixed|absolute)$/.test(s.position))) flat = false;
      if (!flat) break;
      const bg = rgba(s.backgroundColor);
      if (bg[3] > 0) layers.push(bg);
      if (bg[3] === 1) break;
    }
    if (!flat) continue;
    const ground = layers.reverse().reduce((under, layer) => over(layer, under), [255, 255, 255]);
    const a = light(over(fg, ground));
    const b = light(ground);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const want = t.size >= 24 || (t.size >= 18.66 && parseInt(st.fontWeight, 10) >= 700) ? 3 : 4.5;
    const pair = st.color + "|" + ground.map(Math.round).join(",");
    if (ratio >= want || pairs.has(pair)) continue;
    pairs.add(pair);
    add("contrast", t.el, "text at " + Math.round(ratio * 10) / 10 + ":1 against its ground is hard to read (aim for " + want + ":1): <" + t.el.tagName.toLowerCase() + "> " + quote(t.el));
  }

  // Stretches of the page with nothing in them. Blocks much taller than the screen are
  // scroll-driven (pinned): their empty height is scroll distance, not empty screen.
  const blocks = [...document.querySelectorAll("[data-block]")].map((el) => ({ el, b: box(el) }));
  const scrollDriven = [...blocks, ...[...document.querySelectorAll(".pin-spacer")].map((el) => ({ el, b: box(el) }))].filter((x) => x.b.height > vh * 1.5);
  const spans = [...texts, ...media]
    .filter((x) => getComputedStyle(x.el).position !== "fixed" && x.b.height < vh * 3)
    .map((x) => [x.b.top, x.b.bottom])
    .sort((a, b) => a[0] - b[0]);
  const pageHeight = document.documentElement.scrollHeight;
  let edge = 0;
  for (const [top, bottom] of [...spans, [pageHeight, pageHeight]]) {
    const from = edge;
    edge = Math.max(edge, bottom);
    if (top - from <= vh * 0.8) continue;
    if (scrollDriven.some((x) => x.b.top <= from + 1 && x.b.bottom >= top - 1)) continue;
    const owner = blocks.find((x) => x.b.top <= from + 1 && x.b.bottom >= top - 1)?.el ?? null;
    add("empty", owner, "an empty stretch " + Math.round(top - from) + "px tall (" + Math.round(((top - from) / vh) * 10) / 10 + " screens) starting " + Math.round(from) + "px down the page");
  }

  // Cards that are mostly air: a bordered or filled box, narrower than the page, tall, with
  // little in it.
  const cards = [];
  for (const el of document.body.querySelectorAll("div, li, article, section, a")) {
    if (!seen(el)) continue;
    const b = box(el);
    if (b.height < 300 || b.height > vh * 1.5 || b.width < 120 || b.width > vw * 0.92) continue;
    const st = getComputedStyle(el);
    const bordered = ["Top", "Right", "Bottom", "Left"].filter((side) => parseFloat(st["border" + side + "Width"]) > 0 && st["border" + side + "Style"] !== "none").length >= 3;
    const filled = st.backgroundColor !== "rgba(0, 0, 0, 0)" && st.backgroundColor !== "transparent";
    if (!bordered && !filled) continue;
    if (media.some((m) => el.contains(m.el) && m.b.height > 80)) continue;
    const inside = texts.filter((t) => el.contains(t.el));
    if (!inside.length) continue;
    const used = inside.reduce((sum, t) => sum + t.b.height, 0);
    if (used / b.height < 0.3) cards.push({ el, b, share: used / b.height });
  }
  for (const c of cards) {
    if (cards.some((o) => o !== c && c.el.contains(o.el))) continue;
    add("sparse", c.el, "a card " + Math.round(c.b.height) + "px tall whose text fills " + Math.round(c.share * 100) + "% of it looks empty: " + quote(c.el));
  }
  return out;
}

/* Runs in the page. Cuts a tall screenshot into tiles small enough to read. A tile that is
   one flat colour is left out. Positions are in picture pixels. */
async function cutTiles({ src, slice, scale, max }) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const tiles = [];
  let skipped = 0;
  for (let top = 0; top < img.naturalHeight; top += slice) {
    const h = Math.min(slice, img.naturalHeight - top);
    if (h < slice * 0.15 && tiles.length) break;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, top, img.naturalWidth, h, 0, 0, canvas.width, canvas.height);
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let flat = true;
    for (let i = 0; i < px.length && flat; i += 4 * 97) flat = Math.abs(px[i] - px[0]) + Math.abs(px[i + 1] - px[1]) + Math.abs(px[i + 2] - px[2]) < 24;
    if (flat || tiles.length >= max) {
      skipped++;
      continue;
    }
    tiles.push({ from: top, to: top + h, data: canvas.toDataURL("image/png") });
  }
  return { tiles, skipped };
}

/** Writes the look tiles for the passes named in the config. Never throws. */
async function writeLook(browser, results, out, look) {
  const dir = path.join(out, "look");
  const index = { made: new Date().toISOString(), passes: [] };
  try {
    fs.mkdirSync(dir, { recursive: true });
    const page = await browser.newPage();
    for (const r of look.passes.flatMap((id) => results.filter((p) => p?.id === id))) {
      const id = r.id;
      const file = path.join(out, r.screenshot);
      if (!fs.existsSync(file)) continue;
      const phone = id.startsWith("iphone");
      const ratio = phone ? 3 : 1;
      // Desktop: 1440 x 1800 as it is. Phone: one and a half screens, at two thirds size.
      const src = "data:image/png;base64," + fs.readFileSync(file).toString("base64");
      const cut = await page.evaluate(cutTiles, { src, slice: phone ? 1266 * ratio : 1800, scale: phone ? 2 / 3 : 1, max: look.maxTiles });
      const tiles = cut.tiles.map((t, n) => {
        const name = (r.slug ? r.slug + "--" : "") + id + "-" + String(n + 1).padStart(2, "0") + ".png";
        fs.writeFileSync(path.join(dir, name), Buffer.from(t.data.split(",")[1], "base64"));
        const from = Math.round(t.from / ratio);
        const to = Math.round(t.to / ratio);
        const blocks = [...new Set((r.blocks ?? []).filter((b) => b.px && b.px.y < to && b.px.y + b.px.h > from).map((b) => b.block))];
        return { file: name, from, to, blocks };
      });
      if (r.route) (index.pages ??= []).push({ id, route: r.route, tiles, skipped: cut.skipped });
      else index.passes.push({ id, tiles, skipped: cut.skipped });
    }
    await page.close();
  } catch (e) {
    index.error = String(e.message || e).slice(0, 300);
  }
  writeJson(path.join(dir, "index.json"), index);
  return index;
}

/* Runs in the page. Resolves when the fonts are in and no picture or video is still loading. */
async function assetsReady() {
  await document.fonts.ready;
  // A loading="lazy" picture far down the page does not start loading until it is scrolled
  // near, so waiting for it here would never end. Make it load now: the gate needs every
  // picture in the screenshot anyway.
  const pending = [...document.images]
    .filter((img) => !img.complete)
    .map(
      (img) =>
        new Promise((r) => {
          img.onload = r;
          img.onerror = r;
          if (img.loading === "lazy") img.loading = "eager";
        }),
    );
  await Promise.all(pending);
  return true;
}

/* Runs in the page. Stops every video on its first frame. */
async function parkVideos() {
  await Promise.all(
    [...document.querySelectorAll("video")].map(
      (v) =>
        new Promise((resolve) => {
          v.pause();
          v.removeAttribute("autoplay");
          if (v.readyState < 1 || v.currentTime === 0) return resolve();
          v.addEventListener("seeked", () => resolve(), { once: true });
          v.currentTime = 0;
          setTimeout(resolve, 0);
        }),
    ),
  );
}

/* Runs in the page. A short fingerprint of the layout: page size and every block's box. */
function layoutPrint() {
  const d = document.documentElement;
  const boxes = [...document.querySelectorAll("[data-block]")].map((el) => {
    const r = el.getBoundingClientRect();
    return [Math.round(r.left), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)].join(",");
  });
  return `${d.scrollWidth}x${d.scrollHeight}|${boxes.join("|")}`;
}

// The page's clock starts here in every pass and only moves when the gate moves it, so a
// screenshot is taken at the same moment of every animation in every run.
const CLOCK_START = new Date("2026-01-01T12:00:00Z");
const REAL_PAUSE = 30;

/* Runs in the page. Resolves after the browser has really drawn two frames and the page has
   answered them. Scroll events and IntersectionObserver callbacks arrive with a real frame,
   not with the stepped clock, so the gate waits for them before it moves page time on.
   requestAnimationFrame is under the stepped clock, so a fresh observer marks the frame. */
async function realFrames() {
  const hop = () =>
    new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => resolve();
      channel.port2.postMessage(0);
    });
  for (let n = 0; n < 2; n++) {
    await new Promise((resolve) => {
      const io = new IntersectionObserver(() => {
        io.disconnect();
        resolve();
      });
      io.observe(document.documentElement);
    });
    await hop();
    await hop();
  }
}

async function runPass(browser, pass, url, out, { maxPassSeconds = 0, legacy = false, a11y = "fail" } = {}) {
  const context = await browser.newContext(pass.context);
  const page = await context.newPage();
  const began = Date.now();
  // Page time (timers, animation frames, Date, performance.now) is paused and stepped by
  // hand. `tick` lets real events land (scroll, loads), then runs the page for that long.
  // The capture changes the viewport for a moment. While window.__qaHold is set, observers
  // made by the page are not told about it, so nothing re-measures half way through.
  await page.addInitScript(() => {
    for (const name of ["ResizeObserver", "IntersectionObserver"]) {
      const Real = window[name];
      if (!Real) continue;
      window[name] = class extends Real {
        constructor(callback, options) {
          super((entries, observer) => {
            if (!window.__qaHold) callback(entries, observer);
          }, options);
        }
      };
    }
    // The same for the events a viewport change sets off: resize, scroll, media query
    // changes and late font loads.
    const HELD = new Set(["resize", "scroll", "orientationchange", "change", "loading", "loadingdone", "loadingerror"]);
    const wrapped = new WeakMap();
    const wrap = (listener) => {
      if (typeof listener !== "function" && typeof listener?.handleEvent !== "function") return listener;
      if (!wrapped.has(listener)) {
        wrapped.set(listener, function (event) {
          if (window.__qaHold) return;
          return typeof listener === "function" ? listener.call(this, event) : listener.handleEvent(event);
        });
      }
      return wrapped.get(listener);
    };
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      return add.call(this, type, HELD.has(type) ? wrap(listener) : listener, options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      return remove.call(this, type, (listener && wrapped.get(listener)) || listener, options);
    };
    if (window.MediaQueryList?.prototype.addListener) {
      const addMq = MediaQueryList.prototype.addListener;
      const removeMq = MediaQueryList.prototype.removeListener;
      MediaQueryList.prototype.addListener = function (listener) {
        return addMq.call(this, wrap(listener));
      };
      MediaQueryList.prototype.removeListener = function (listener) {
        return removeMq.call(this, (listener && wrapped.get(listener)) || listener);
      };
    }
  });
  await page.clock.install({ time: CLOCK_START });
  await page.clock.pauseAt(new Date(CLOCK_START.getTime() + 1000));
  const tick = async (ms) => {
    await page.evaluate(realFrames);
    await page.waitForTimeout(REAL_PAUSE);
    await page.clock.runFor(ms);
  };
  const idle = () => page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  // Real time, not page time: waits until the page has stopped changing its own DOM (late
  // scripts mounting a canvas, for example), so page time starts from the same state in
  // every run. Gives up after five seconds.
  const quiet = async () => {
    let last = -1;
    let same = 0;
    for (let look = 0; look < 50 && same < 3; look++) {
      await page.waitForTimeout(100);
      const count = await page.evaluate(() => {
        if (window.__qaChanges === undefined) {
          window.__qaChanges = 0;
          new MutationObserver((list) => (window.__qaChanges += list.length)).observe(document.documentElement, { subtree: true, childList: true, attributes: true });
        }
        return window.__qaChanges;
      });
      same = count === last ? same + 1 : 0;
      last = count;
    }
  };
  // Real seconds spent in each stage of the pass: load, scroll, settle, freeze, capture.
  const stages = {};
  let stageName = "load";
  let stageBegan = Date.now();
  const stage = (next) => {
    stages[stageName] = Math.round(((stages[stageName] ?? 0) + (Date.now() - stageBegan) / 1000) * 10) / 10;
    stageName = next;
    stageBegan = Date.now();
  };
  const result = { id: pass.id, pass: true, pageErrors: [], overflowPx: 0, hidden: [], wide: [], blocks: [], consoleErrors: [], failedRequests: [], screenshot: pass.shot ?? `${pass.id}.png`, ...(pass.route ? { route: pass.route, slug: pass.slug } : {}) };
  page.on("pageerror", (e) => result.pageErrors.push(String(e.message || e).slice(0, 500)));
  page.on("console", (m) => m.type() === "error" && result.consoleErrors.push(m.text().slice(0, 500)));
  page.on("requestfailed", (r) => result.failedRequests.push(`${r.url().slice(0, 200)} (${r.failure()?.errorText ?? "failed"})`));
  page.on("response", (r) => r.status() >= 400 && result.failedRequests.push(`${r.url().slice(0, 200)} (${r.status()})`));

  // A pass that runs past qa.maxPassSeconds is cut off: closing its context ends whatever
  // step it is in.
  let over = false;
  const faults = [];
  const limit = maxPassSeconds > 0 ? setTimeout(() => ((over = true), context.close().catch(() => {})), maxPassSeconds * 1000) : null;
  const changes = () => page.evaluate(() => window.__qaChanges ?? 0);
  try {
    await page.goto(pass.url ?? url, { waitUntil: "load", timeout: 60000 });
    await idle();
    await page.evaluate(assetsReady);
    await quiet();
    await tick(600);
    await idle();
    await quiet();
    await tick(600);

    stage("scroll");
    const height = pass.context.viewport.height;
    let y = 0;
    for (let step = 0; step < 400; step++) {
      const size = await page.evaluate(() => {
        const d = document.documentElement;
        return { overflow: d.scrollWidth - d.clientWidth, height: d.scrollHeight };
      });
      result.overflowPx = Math.max(result.overflowPx, size.overflow);
      if (y + height >= size.height) break;
      y += Math.round(height * 0.8);
      await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
      await tick(220);
    }

    if (pass.reduce) result.hidden = await page.evaluate(findHidden);
    // Back to the top, and checked: a smooth-scroll library that is still easing toward the
    // last step can pull the page back down, so ask until the page stays at 0 twice.
    const toTop = async () => {
      for (let look = 0, held = 0; look < 20 && held < 2; look++) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await tick(400);
        held = (await page.evaluate(() => window.scrollY)) === 0 ? held + 1 : 0;
      }
    };
    await toTop();
    stage("settle");
    // Settle: everything loaded, every one-shot animation run to its end, videos parked,
    // and the layout the same for two looks in a row.
    await idle();
    await page.evaluate(assetsReady);
    await quiet();
    if (legacy) await tick(SETTLE_MS);
    stage("freeze");
    // Blocks that draw frame by frame hold one fixed frame from here on (useStill in
    // motion/core.ts). They ran normally through the load and the scroll walk. The freeze
    // comes before the long settle, so the settle's frames do not each redraw a canvas.
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-motion-freeze", "");
      window.dispatchEvent(new Event("motion:freeze"));
    });
    await quiet();
    await tick(FREEZE_MS);
    if (!legacy) {
      stage("settle");
      for (let spent = 0, still = 0; spent < SETTLE_MS && still < 2; spent += SETTLE_STEP) {
        const before = await changes();
        await tick(SETTLE_STEP);
        still = (await changes()) === before ? still + 1 : 0;
      }
    }
    await quiet();
    await tick(200);
    await page.evaluate(parkVideos);
    let print = "";
    for (let look = 0; look < 10; look++) {
      await tick(200);
      const now = await page.evaluate(layoutPrint);
      if (now === print) break;
      print = now;
    }
    if (result.overflowPx > MAX_OVERFLOW) result.wide = await page.evaluate(findWide, MAX_OVERFLOW);
    await toTop();
    result.blocks = await page.evaluate(findBlocks);
    result.design = await page.evaluate(findDesign, pass.id.startsWith("iphone")).catch((e) => [{ kind: "notes-error", block: "page", text: "the design notes could not be measured: " + String(e.message || e).split("\n")[0].slice(0, 200) }]);
    result.scrollY = await page.evaluate(() => window.scrollY);
    // End CSS transitions and finite CSS animations, and reset endless ones.
    await page.evaluate(() => {
      for (const anim of document.getAnimations()) {
        const endless = anim.effect?.getComputedTiming().endTime === Infinity;
        try {
          if (endless) anim.cancel();
          else anim.finish();
        } catch {}
      }
    });
    stage("capture");
    // The whole page in one picture, without resizing the viewport. A full-page screenshot
    // that resizes it fires resize handlers on a paused clock: canvases clear and never
    // redraw, and scroll-driven layout is measured again half way.
    const full = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }));
    // The capture resizes a phone page for a moment. Hold every canvas and what holds it at
    // its size, and keep the resize from the page's own handlers, so no canvas is cleared.
    await page.evaluate(() => {
      window.__qaHold = true;
      for (const canvas of document.querySelectorAll("canvas")) {
        const chain = [];
        for (let el = canvas; el && el !== document.body; el = el.parentElement) chain.push([el, el.getBoundingClientRect()]);
        for (const [el, r] of chain) Object.assign(el.style, { width: `${r.width}px`, height: `${r.height}px`, minHeight: "0", maxHeight: "none" });
      }
    });
    await page.waitForTimeout(100);
    const cdp = await context.newCDPSession(page);
    const shot = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: full.width, height: full.height, scale: pass.scale ?? 1 } });
    fs.writeFileSync(path.join(out, result.screenshot), Buffer.from(shot.data, "base64"));
    await cdp.detach();
    // After the picture, so nothing here can change it.
    stage("access");
    try {
      const access = await checkAccess(page, pass, a11y);
      result.a11y = access.a11y;
      faults.push(...access.faults);
      (result.design ??= []).push(...access.notes);
    } catch (e) {
      if (!over) (result.design ??= []).push({ kind: "notes-error", block: "page", text: "the accessibility check could not finish: " + String(e.message || e).split("\n")[0].slice(0, 200) });
    }
  } catch (e) {
    if (!over) result.pageErrors.push(`The check could not finish: ${String(e.message || e).slice(0, 300)}`);
  }
  clearTimeout(limit);
  stage("done");
  result.stages = stages;
  if (over) {
    const [slowest, spent] = Object.entries(stages).sort((a, b) => b[1] - a[1])[0];
    result.timeout = `${pass.id} ran past the limit of ${maxPassSeconds} seconds (qa.maxPassSeconds). Slowest stage: ${slowest}, ${spent} seconds.`;
  }
  await context.close().catch(() => {});
  result.seconds = Math.round((Date.now() - began) / 100) / 10;

  result.failures = [
    ...(result.timeout ? [result.timeout] : []),
    ...result.pageErrors.map((e) => `page error: ${e}`),
    ...(result.overflowPx > MAX_OVERFLOW ? [`sideways overflow of ${result.overflowPx}px`] : []),
    ...result.hidden.map((h) => `hidden with reduced motion: <${h.tag}> "${h.text}" (${h.why})`),
    ...faults.map((f) => f.text),
  ];
  // The same faults, each with the block it sits in ("page" when it is in none).
  const wideBlocks = [...new Set(result.wide.map((w) => w.block))];
  result.problems = [
    ...(result.timeout ? [{ kind: "timeout", block: "page", text: result.timeout }] : []),
    ...result.pageErrors.map((e) => ({ kind: "page-error", block: "page", text: `page error: ${e}` })),
    ...(result.overflowPx > MAX_OVERFLOW
      ? (wideBlocks.length ? wideBlocks : ["page"]).map((block) => ({
          kind: "overflow",
          block,
          text: `sideways overflow of ${result.overflowPx}px${result.wide.filter((w) => w.block === block).map((w) => ` (<${w.tag}> ${w.width}px wide)`).join("")}`,
        }))
      : []),
    ...result.hidden.map((h) => ({ kind: "hidden", block: h.block ?? "page", text: `hidden with reduced motion: <${h.tag}> "${h.text}" (${h.why})` })),
    ...faults,
  ];
  result.pass = result.failures.length === 0;
  return result;
}

/** Checks one address. Writes screenshots and report.json into `out`. */
export async function runGate({ url, out, site = "", routes = ["/"] }) {
  const { chromium, devices } = await import("playwright");
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  const { defaultBrowserType: _unused, ...iphone } = devices["iPhone 13"];
  const desktop = { viewport: { width: 1440, height: 900 } };
  // The phone pages run at pixel ratio 1 and the picture is scaled up to the phone's 3 at
  // capture. The capture itself runs at ratio 1, and a page whose ratio changes under a
  // paused clock clears its canvases and cannot redraw them.
  const phone = { ...iphone, deviceScaleFactor: 1 };
  const home = [
    { id: "desktop-motion", context: { ...desktop, reducedMotion: "no-preference" } },
    { id: "desktop-reduce", reduce: true, context: { ...desktop, reducedMotion: "reduce" } },
    { id: "iphone13-motion", scale: 3, context: { ...phone, reducedMotion: "no-preference" } },
    { id: "iphone13-reduce", reduce: true, scale: 3, context: { ...phone, reducedMotion: "reduce" } },
  ];
  // The same four passes for every other page. Their pictures go in pages/<slug>/.
  const base = url.replace(/\/+$/, "");
  const others = [...new Set(routes)].filter((r) => typeof r === "string" && r.startsWith("/") && r !== "/");
  const passes = [
    ...home,
    ...others.flatMap((route) => {
      const slug = route.replace(/^\/+|\/+$/g, "").replace(/[^A-Za-z0-9]+/g, "-") || "page";
      fs.mkdirSync(path.join(out, "pages", slug), { recursive: true });
      return home.map((p) => ({ ...p, route, slug, url: base + route, shot: `pages/${slug}/${p.id}.png` }));
    }),
  ];

  // The passes run side by side, qa.parallel at a time. Each has its own context and its
  // own paused clock, so one cannot change what another draws.
  // QA_LEGACY=1 is for measuring only: the Phase 4 order (full settle, then freeze) with
  // one pass at a time, to compare run times. Never use it for a real QA run.
  const legacy = process.env.QA_LEGACY === "1";
  const config = qaConfig();
  const began = Date.now();
  const browser = await chromium.launch();
  const results = new Array(passes.length);
  let look = null;
  let next = 0;
  const worker = async () => {
    while (next < passes.length) {
      const n = next++;
      results[n] = await runPass(browser, passes[n], url, out, { maxPassSeconds: config.maxPassSeconds, legacy, a11y: config.a11y });
    }
  };
  try {
    await Promise.all(Array.from({ length: legacy ? 1 : config.parallel }, worker));
    look = await writeLook(browser, results, out, lookConfig());
  } finally {
    await browser.close();
  }
  const pages = others.map((route) => {
    const mine = results.filter((r) => r.route === route);
    return { route, slug: mine[0]?.slug ?? "", pass: mine.every((r) => r.pass), passes: mine };
  });
  const report = {
    site,
    url,
    checked: new Date().toISOString(),
    lock: site ? lockPrint(site) : "",
    pass: results.every((r) => r.pass),
    seconds: Math.round((Date.now() - began) / 100) / 10,
    passes: results.filter((r) => !r.route),
    ...(pages.length ? { pages } : {}),
    look,
  };
  writeJson(path.join(out, "report.json"), report);
  return report;
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

async function waitFor(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

/** Builds a site, serves the production build on a free port, runs the gate, stops the server. */
export async function qaSite(name, { build = true } = {}) {
  const dir = siteDir(name);
  const out = path.join(buildDir(name), "qa");
  const failed = (reason) => {
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
    const report = { site: name, url: "", checked: new Date().toISOString(), pass: false, error: reason, passes: [] };
    writeJson(path.join(out, "report.json"), report);
    return report;
  };

  let next;
  try {
    next = createRequire(path.join(dir, "package.json")).resolve("next/dist/bin/next");
  } catch {
    return failed("Next.js is not installed for this site. Run npm install in motion-studio.");
  }
  const env = cleanEnv();
  if (build) {
    const made = spawnSync(process.execPath, [next, "build"], { cwd: dir, env, encoding: "utf8", windowsHide: true });
    if (made.status !== 0) return failed(`The production build failed: ${(made.stderr || made.stdout || "").trim().slice(-600)}`);
  }

  const port = await freePort();
  const server = spawn(process.execPath, [next, "start", "-p", String(port), "-H", "127.0.0.1"], { cwd: dir, env, stdio: "ignore", windowsHide: true });
  const url = `http://127.0.0.1:${port}/`;
  try {
    if (!(await waitFor(url, 60000))) return failed("The production server did not start.");
    const routes = siteRoutes(dir);
    const limit = qaConfig().maxRoutes;
    const report = await runGate({ url, out, site: name, routes: routes.slice(0, limit) });
    if (routes.length > limit) {
      // Said in the report, so nobody takes a pass for a check of every page.
      report.routesSkipped = routes.slice(limit);
      writeJson(path.join(out, "report.json"), report);
    }
    return report;
  } catch (e) {
    return failed(`The check could not run: ${String(e.message || e).slice(0, 400)}`);
  } finally {
    killTree(server.pid);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const url = value("--url");
  const name = args.find((a, i) => !a.startsWith("--") && !["--url", "--out", "--routes"].includes(args[i - 1]));

  let report;
  if (url) {
    report = await runGate({ url, out: path.resolve(value("--out") ?? path.join(root, "qa-out")), routes: ["/", ...(value("--routes") ?? "").split(",").filter(Boolean)] });
  } else if (validName(name) && fs.existsSync(siteDir(name))) {
    report = await qaSite(name, { build: !args.includes("--no-build") });
  } else {
    console.error("Give an existing site (npm run qa -- <name>) or an address (--url <url> --out <folder>).");
    process.exit(1);
  }

  if (report.error) console.log(`FAIL  ${report.error}`);
  for (const p of [...report.passes, ...(report.pages ?? []).flatMap((g) => g.passes)]) {
    console.log(`${p.pass ? "pass" : "FAIL"}  ${p.route ? p.route + "  " : ""}${p.id}  ${p.seconds ?? "?"}s (${Object.entries(p.stages ?? {}).map(([k, v]) => `${k} ${v}`).join(", ")}), overflow ${p.overflowPx}px, ${p.consoleErrors.length} console errors, ${p.failedRequests.length} failed requests`);
    for (const f of p.failures) console.log(`      ${f}`);
    for (const d of p.design ?? []) console.log(`      note (${d.block}): ${d.text}`);
  }
  if (report.routesSkipped?.length) console.log(`NOT CHECKED (over qa.maxRoutes): ${report.routesSkipped.join(", ")}`);
  const tiles = [...(report.look?.passes ?? []), ...(report.look?.pages ?? [])].reduce((n, p) => n + p.tiles.length, 0);
  if (tiles) console.log(`${tiles} look tiles in qa/look`);
  if (report.seconds) console.log(`whole run ${report.seconds}s`);
  console.log(report.pass ? "\nQA gate: pass" : "\nQA gate: FAIL");
  process.exit(report.pass ? 0 : 1);
}
