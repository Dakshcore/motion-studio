// The visual half of the scope check. Compares the QA screenshots taken before a fix with
// the ones taken after it, one block at a time.
//   node scripts/visual-diff.mjs <name>     compare .studio-build/qa-pre with .studio-build/qa
//
// For every block box in the QA report it records:
//   share   the part of the box's pixels that changed (0 to 1). Each box is cut from its own
//           screenshot at its own position, so a block that only slid down the page has a
//           share near 0.
//   moved   how far the box moved or grew, in screenshot pixels.
// An unflagged block is warned about when its share is above the threshold, or when it
// moved or changed size and no flagged block changed size in that pass (a flagged block
// that grows pushes everything below it, and that is expected).
// Every block that changed or moved gets a before/after pair. "pixels": the block's own box,
// cut from each screenshot. "moved": the same strip of the page from each screenshot, full
// width, with the block's box outlined, so the move itself can be seen.
// Blocks that draw on a canvas or play video ("animatedBlocks" in the config) never give
// the same picture twice. For them, and for any block whose box overlaps one, a pixel
// difference is recorded but not warned about. Their position and size are still checked.
//
// No image library: the comparison runs on a canvas in the Chromium that Playwright installs.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildDir, readJson, root, validName } from "./lib.mjs";

/** Limits for the check: the "scope" key of studio/build-config.json. */
export function scopeConfig() {
  const file = (readJson(path.join(root, "studio", "build-config.json"), {}) ?? {}).scope ?? {};
  const num = (key, fallback) => (typeof file[key] === "number" && file[key] >= 0 ? file[key] : fallback);
  const animated = Array.isArray(file.animatedBlocks) ? file.animatedBlocks.filter((b) => typeof b === "string") : ["BlobHero", "GlassScene", "ShaderHero", "ShardScene", "VideoHero", "VideoScrub"];
  return { visualThreshold: num("visualThreshold", 0.02), pixelTolerance: num("pixelTolerance", 24), movePx: num("movePx", 6), animatedBlocks: animated };
}

/* Runs in the page. */
async function compareInPage({ before, after, boxes, tolerance, threshold, movePx }) {
  const load = (src) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("a screenshot could not be read"));
      img.src = src;
    });
  const [a, b] = await Promise.all([load(before), load(after)]);
  // Cut by the box in CSS pixels when the report has it (Phase 5 on): the same block then
  // lands on the same pixels whatever the page height. Older reports only have percentages.
  const rect = (img, box) => {
    if (!box) return box;
    if (box.px && box.px.page > 0) {
      const s = img.naturalWidth / box.px.page;
      return { x: Math.round(box.px.x * s), y: Math.round(box.px.y * s), w: Math.round(box.px.w * s), h: Math.round(box.px.h * s) };
    }
    return {
      x: Math.round((box.x / 100) * img.naturalWidth),
      y: Math.round((box.y / 100) * img.naturalHeight),
      w: Math.round((box.w / 100) * img.naturalWidth),
      h: Math.round((box.h / 100) * img.naturalHeight),
    };
  };
  const cut = (img, r, w, h, scale) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, r.x, r.y, w, h, 0, 0, canvas.width, canvas.height);
    return canvas;
  };
  const picture = (img, r) => {
    const scale = Math.min(1, 700 / r.w, 1400 / r.h);
    return cut(img, r, r.w, r.h, scale).toDataURL("image/png");
  };

  // The same strip of both pages, full width, with one box outlined in each.
  const context = (ra, rb) => {
    const pad = 160;
    const top = Math.max(0, Math.min(ra.y, rb.y) - pad);
    const bottom = Math.max(ra.y + ra.h, rb.y + rb.h) + pad;
    const width = Math.max(a.naturalWidth, b.naturalWidth);
    const scale = Math.min(1, 700 / width, 1400 / (bottom - top));
    const draw = (img, r) => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round((bottom - top) * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const h = Math.max(0, Math.min(bottom, img.naturalHeight) - top);
      if (h > 0) ctx.drawImage(img, 0, top, img.naturalWidth, h, 0, 0, img.naturalWidth * scale, h * scale);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ff2d8a";
      ctx.strokeRect(r.x * scale + 1.5, (r.y - top) * scale + 1.5, r.w * scale - 3, r.h * scale - 3);
      return canvas.toDataURL("image/png");
    };
    return [draw(a, ra), draw(b, rb)];
  };

  const out = [];
  for (const box of boxes) {
    const ra = rect(a, box.pre);
    const rb = rect(b, box.post);
    const item = { key: box.key, block: box.block, share: 1, moved: null, pre: ra, post: rb, beforePng: "", afterPng: "" };
    if (ra && rb && ra.w > 0 && ra.h > 0 && rb.w > 0 && rb.h > 0) {
      const w = Math.min(ra.w, rb.w);
      const h = Math.min(ra.h, rb.h);
      const scale = Math.min(1, 3000 / w, 6000 / h);
      const ca = cut(a, ra, w, h, scale);
      const cb = cut(b, rb, w, h, scale);
      const da = ca.getContext("2d").getImageData(0, 0, ca.width, ca.height).data;
      const db = cb.getContext("2d").getImageData(0, 0, cb.width, cb.height).data;
      let changed = 0;
      for (let i = 0; i < da.length; i += 4) {
        if (Math.abs(da[i] - db[i]) > tolerance || Math.abs(da[i + 1] - db[i + 1]) > tolerance || Math.abs(da[i + 2] - db[i + 2]) > tolerance) changed++;
      }
      // Pixels that exist in only one of the two boxes count as changed.
      const shared = w * h;
      const largest = Math.max(ra.w * ra.h, rb.w * rb.h);
      item.share = (changed / (da.length / 4)) * (shared / largest) + (largest - shared) / largest;
      item.moved = { dx: rb.x - ra.x, dy: rb.y - ra.y, dw: rb.w - ra.w, dh: rb.h - ra.h };
    }
    const m = item.moved;
    if (item.share > threshold) {
      if (ra && ra.w > 0 && ra.h > 0) item.beforePng = picture(a, ra);
      if (rb && rb.w > 0 && rb.h > 0) item.afterPng = picture(b, rb);
    } else if (m && (Math.abs(m.dx) > movePx || Math.abs(m.dy) > movePx || Math.abs(m.dw) > movePx || Math.abs(m.dh) > movePx)) {
      [item.beforePng, item.afterPng] = context(ra, rb);
    }
    out.push(item);
  }
  return { before: { w: a.naturalWidth, h: a.naturalHeight }, after: { w: b.naturalWidth, h: b.naturalHeight }, boxes: out };
}

/* The nth box of each block name, so two uses of one block are told apart. */
function keyed(blocks) {
  const seen = {};
  return (blocks ?? []).map((box) => {
    const n = (seen[box.block] = (seen[box.block] ?? 0) + 1);
    return { key: `${box.block}#${n}`, ...box };
  });
}

/**
 * Compares two QA folders. `flagged` is the list of blocks the fix was asked to touch.
 * Returns { ok, error, threshold, tolerance, movePx, passes: [{ id, pageGrew, blocks }], warnings }.
 * Pictures of every block that changed or moved are written to `picturesDir`.
 */
export async function visualCheck(preDir, postDir, flagged, picturesDir) {
  const config = scopeConfig();
  const result = { ok: true, error: "", threshold: config.visualThreshold, tolerance: config.pixelTolerance, movePx: config.movePx, passes: [], warnings: [] };
  const pre = readJson(path.join(preDir, "report.json"));
  const post = readJson(path.join(postDir, "report.json"));
  if (!pre?.passes || !post?.passes) return { ...result, ok: false, error: "There is no QA report from before the fix, or none from after it, so nothing could be compared." };
  const flaggedSet = new Set(flagged);
  fs.rmSync(picturesDir, { recursive: true, force: true });

  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    // The home page passes keep their plain ids. Every other page is compared too: its
    // passes are matched by route and pass id, and labelled "<slug>--<pass id>".
    const pairs = post.passes.map((after) => ({ after, before: pre.passes.find((p) => p.id === after.id), label: after.id }));
    for (const pg of post.pages ?? []) {
      const prior = (pre.pages ?? []).find((q) => q.route === pg.route);
      for (const after of pg.passes ?? []) {
        pairs.push({ after, before: prior?.passes?.find((p) => p.id === after.id), label: `${pg.slug}--${after.id}`, route: pg.route });
      }
    }
    for (const { after, before, label, route } of pairs) {
      const fileA = before && path.join(preDir, before.screenshot);
      const fileB = path.join(postDir, after.screenshot);
      if (!before || !fs.existsSync(fileA) || !fs.existsSync(fileB)) {
        result.passes.push({ id: label, ...(route ? { route } : {}), error: "A screenshot is missing.", blocks: [] });
        continue;
      }
      const a = keyed(before.blocks);
      const b = keyed(after.blocks);
      const keys = [...new Set([...a.map((x) => x.key), ...b.map((x) => x.key)])];
      const boxes = keys.map((key) => ({ key, block: key.split("#")[0], pre: a.find((x) => x.key === key) ?? null, post: b.find((x) => x.key === key) ?? null }));
      const data = (file) => `data:image/png;base64,${fs.readFileSync(file).toString("base64")}`;
      const compared = await page.evaluate(compareInPage, { before: data(fileA), after: data(fileB), boxes, tolerance: config.pixelTolerance, threshold: config.visualThreshold, movePx: config.movePx });

      const big = (m) => m && (Math.abs(m.dx) > config.movePx || Math.abs(m.dy) > config.movePx || Math.abs(m.dw) > config.movePx || Math.abs(m.dh) > config.movePx);
      const resized = (m) => m && (Math.abs(m.dw) > config.movePx || Math.abs(m.dh) > config.movePx);
      // A flagged block that changed size explains boxes moving elsewhere on the page.
      const flaggedResized = compared.boxes.some((x) => flaggedSet.has(x.block) && (resized(x.moved) || !x.moved));
      const lively = boxes.filter((x) => config.animatedBlocks.includes(x.block)).map((x) => x.post ?? x.pre);
      const overlaps = (p, q) => p && q && p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
      const blocks = compared.boxes.map((x) => {
        const isFlagged = flaggedSet.has(x.block);
        const own = boxes.find((y) => y.key === x.key);
        const animated = config.animatedBlocks.includes(x.block) || lively.some((q) => overlaps(own.post ?? own.pre, q));
        const share = Math.round(x.share * 10000) / 10000;
        const changed = share > config.visualThreshold;
        const moved = big(x.moved);
        let warn = false;
        let why = "";
        const reasons = [];
        if (!isFlagged && changed) {
          if (!x.pre || !x.post) {
            warn = true;
            reasons.push(!x.pre ? "the block is new on the page" : "the block is gone from the page");
          } else if (animated) {
            reasons.push("its pixels differ, but it is an animated block or sits over one, and those differ between any two runs");
          } else {
            warn = true;
            reasons.push(`${(share * 100).toFixed(2)}% of its pixels changed`);
          }
        }
        if (!isFlagged && moved) {
          if (flaggedResized) reasons.push("it moved, which a flagged block changing size explains");
          else {
            warn = true;
            reasons.push(`it moved or changed size (x ${x.moved.dx}px, y ${x.moved.dy}px, width ${x.moved.dw}px, height ${x.moved.dh}px) and no flagged block changed size`);
          }
        }
        why = reasons.join("; ");
        // "pixels": the block's own picture changed. "moved": only its place or size did.
        const kind = changed ? "pixels" : moved ? "moved" : "";
        const entry = { key: x.key, block: x.block, share, moved: x.moved, flagged: isFlagged, animated, changed, kind, warn, why, before: "", after: "" };
        if (kind) {
          fs.mkdirSync(picturesDir, { recursive: true });
          const stem = `${label}-${x.key.replace("#", "-").toLowerCase()}${kind === "moved" ? "-moved" : ""}`.replace(/[^a-z0-9-]/g, "");
          for (const [side, png] of [["before", x.beforePng], ["after", x.afterPng]]) {
            if (!png) continue;
            fs.writeFileSync(path.join(picturesDir, `${stem}-${side}.png`), Buffer.from(png.split(",")[1], "base64"));
            entry[side] = `${stem}-${side}.png`;
          }
        }
        if (warn) result.warnings.push({ pass: label, ...(route ? { route } : {}), block: x.block, key: x.key, share, why });
        return entry;
      });
      result.passes.push({ id: label, ...(route ? { route } : {}), pageBefore: compared.before, pageAfter: compared.after, blocks });
    }
  } catch (e) {
    result.ok = false;
    result.error = `The visual check stopped: ${e.message}`;
  } finally {
    await browser.close();
  }
  return result;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [name, ...flagged] = process.argv.slice(2);
  if (!validName(name)) {
    console.error("Give a site: node scripts/visual-diff.mjs <name> [flagged block ...]");
    process.exit(1);
  }
  const dir = buildDir(name);
  const out = await visualCheck(path.join(dir, "qa-pre"), path.join(dir, "qa"), flagged, path.join(dir, "scope-visual"));
  console.log(JSON.stringify(out, null, 1));
}
