"use server";

import fs from "node:fs";
import path from "node:path";
import { validSiteName } from "../../new/brief-schema";
import { review, siteFolder, type Answer } from "../review";

/* Each action runs one command of scripts/review.mjs and returns an error message, or "". */
const message = (answer: Answer) => (answer.ok ? "" : answer.error || "That did not work.");
const ID = /^[a-z0-9-]{1,90}$/;

export async function addNote(name: string, note: { pass: string; x: number; y: number; text: string; block: string; route?: string }): Promise<string> {
  return message(review("note-add", name, [], JSON.stringify(note)));
}

export async function resolveNote(name: string, id: string): Promise<string> {
  if (!ID.test(id)) return "Bad id.";
  return message(review("note-resolve", name, [id]));
}

export async function resolvePlaceholder(name: string, id: string): Promise<string> {
  if (!ID.test(id)) return "Bad id.";
  return message(review("placeholder-resolve", name, [id]));
}

export async function approve(name: string): Promise<string> {
  return message(review("approve", name));
}

export async function requestFixes(name: string): Promise<string> {
  return message(review("request-fixes", name));
}

type ContentAnswer = Answer & { file?: string; placeholders?: number; bytes?: number; imported?: string[]; problems?: string[] };
const detail = (answer: ContentAnswer) => (answer.ok ? "" : [answer.error || "That did not work.", ...(answer.problems ?? [])].join(" "));

/** Writes the offline content request. Returns { error } or { file }: the path to send to the client. */
export async function makeContentRequest(name: string): Promise<{ error: string; file: string }> {
  const answer = review<ContentAnswer>("request", name, [], undefined, "content.mjs");
  return { error: detail(answer), file: answer.ok ? `${answer.file} (${answer.placeholders} to fill in, ${Math.round((answer.bytes ?? 0) / 1024)} KB)` : "" };
}

/** Saves the picked answers.json under the site's build folder, then runs the import on it. */
export async function importAnswers(name: string, fileName: string, text: string): Promise<string> {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) return "This only works in the local studio.";
  if (!validSiteName(name) || !fs.existsSync(path.join(siteFolder(name), "package.json"))) return "That site does not exist.";
  if (typeof text !== "string" || text.length === 0 || text.length > 1024 * 1024) return "Pick an answers.json file under 1 MB.";
  const safe = (String(fileName).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 60) || "answers.json").replace(/^\.+/, "_");
  const folder = path.join(siteFolder(name), ".studio-build", "content-request", "uploads");
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, safe);
  fs.writeFileSync(file, text);
  return detail(review<ContentAnswer>("import", name, [file], undefined, "content.mjs"));
}
