#!/usr/bin/env node
// Checks the video clips in a site's public/video/ against the clip rules in AGENTS.md
// ("Video from the generator"). Needs ffprobe on the PATH; without it the check says so and
// passes nothing it could not read.
//
//   node scripts/assets-check.mjs <name> [--dir <folder>]
//
// A clip whose file name contains "scrub" is held to the VideoScrub rules; every other clip
// to the VideoHero rules. Failures: no ffprobe answer, an audio track, a codec other than
// H.264, no poster JPG with the same name, a length outside the range, a scrub clip where
// not every frame is a keyframe, moov after mdat (no faststart). Notes: size, resolution.
// Not checked: that a hero clip's last frame matches its first.
//
// This is also the contract the cinematic video generator's output must meet.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { siteDir, validName } from "./lib.mjs";

const RULES = {
  hero: { min: 6, max: 12, w: 1920, h: 1080, mb: 4 },
  scrub: { min: 4, max: 8, w: 1280, h: 720, mb: 12 },
};

const probe = (args) => spawnSync("ffprobe", ["-v", "error", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

/** moov must come before mdat in the first bytes of the file for a clip to start playing early. */
function faststart(file) {
  const fd = fs.openSync(file, "r");
  try {
    let pos = 0;
    const size = fs.fstatSync(fd).size;
    const head = Buffer.alloc(16);
    while (pos + 8 <= size) {
      fs.readSync(fd, head, 0, 16, pos);
      let len = head.readUInt32BE(0);
      const type = head.toString("latin1", 4, 8);
      if (type === "moov") return true;
      if (type === "mdat") return false;
      if (len === 1) len = Number(head.readBigUInt64BE(8));
      if (len < 8) return false;
      pos += len;
    }
  } finally {
    fs.closeSync(fd);
  }
  return false;
}

export function checkAssets(folder) {
  const out = { available: true, clips: [], failures: [], notes: [] };
  if (!fs.existsSync(folder)) return out;
  const clips = fs.readdirSync(folder).filter((f) => /\.(mp4|webm|mov)$/i.test(f));
  if (!clips.length) return out;
  if (spawnSync("ffprobe", ["-version"], { encoding: "utf8" }).status !== 0) {
    return { ...out, available: false, notes: ["ffprobe is not installed, so the video clips were not checked."] };
  }
  for (const f of clips) {
    const file = path.join(folder, f);
    const kind = /scrub/i.test(f) ? "scrub" : "hero";
    const rule = RULES[kind];
    const bad = (text) => out.failures.push(`${f}: ${text}`);
    const note = (text) => out.notes.push(`${f}: ${text}`);
    const info = probe(["-show_entries", "format=duration,size:stream=codec_type,codec_name,width,height", "-of", "json", file]);
    let data;
    try {
      data = JSON.parse(info.stdout);
    } catch {
      bad("ffprobe could not read the file");
      continue;
    }
    const streams = data.streams ?? [];
    const video = streams.find((s) => s.codec_type === "video");
    const duration = Number(data.format?.duration);
    if (!video) {
      bad("no video stream");
      continue;
    }
    if (streams.some((s) => s.codec_type === "audio")) bad("has an audio track (clips must be silent: ffmpeg -an)");
    if (video.codec_name !== "h264") bad(`codec is ${video.codec_name}, not H.264`);
    if (!/\.mp4$/i.test(f)) bad("is not an MP4 file");
    else if (!faststart(file)) bad("is not faststart (ffmpeg -movflags +faststart)");
    if (!Number.isFinite(duration) || duration < rule.min || duration > rule.max) bad(`is ${Number.isFinite(duration) ? duration.toFixed(1) : "?"} s, outside ${rule.min} to ${rule.max} s for a ${kind} clip`);
    if (video.width > rule.w || video.height > rule.h) note(`${video.width}x${video.height} is larger than the ${rule.w}x${rule.h} a ${kind} clip needs`);
    const mb = Number(data.format?.size) / 1048576;
    if (mb > rule.mb) note(`${mb.toFixed(1)} MB is over the ${rule.mb} MB aim for a ${kind} clip`);
    if (!fs.existsSync(path.join(folder, f.replace(/\.[^.]+$/, ".jpg")))) bad(`has no poster (${f.replace(/\.[^.]+$/, ".jpg")}, the first frame as JPG)`);
    if (kind === "scrub") {
      const frames = probe(["-select_streams", "v:0", "-show_entries", "frame=key_frame", "-of", "csv=p=0", file]);
      const flags = frames.stdout.split("\n").map((l) => l.trim().split(",")[0]).filter(Boolean);
      const keys = flags.filter((v) => v === "1").length;
      if (!flags.length || keys !== flags.length) bad(`only ${keys} of ${flags.length} frames are keyframes (ffmpeg -g 1), so scrolling back will stutter`);
    }
    out.clips.push({ file: f, kind, seconds: Math.round(duration * 10) / 10 });
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const name = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--dir");
  const dirFlag = args.includes("--dir") ? args[args.indexOf("--dir") + 1] : "";
  if (!dirFlag && !validName(name)) {
    console.error("Give a site: node scripts/assets-check.mjs <name>  (or --dir <folder of clips>)");
    process.exit(1);
  }
  const folder = dirFlag ? path.resolve(dirFlag) : path.join(siteDir(name), "public", "video");
  const r = checkAssets(folder);
  for (const c of r.clips) console.log(`clip  ${c.file} (${c.kind}, ${c.seconds} s)`);
  for (const f of r.failures) console.log(`FAIL  ${f}`);
  for (const n of r.notes) console.log(`note  ${n}`);
  if (!r.clips.length && r.available) console.log("No clips in " + folder);
  console.log(r.failures.length ? "\nAsset check: FAIL" : "\nAsset check: pass");
  process.exit(r.failures.length ? 1 : 0);
}
