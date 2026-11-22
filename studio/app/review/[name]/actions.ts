"use server";

import { review, type Answer } from "../review";

/* Each action runs one command of scripts/review.mjs and returns an error message, or "". */
const message = (answer: Answer) => (answer.ok ? "" : answer.error || "That did not work.");
const ID = /^[a-z0-9-]{1,90}$/;

export async function addNote(name: string, note: { pass: string; x: number; y: number; text: string; block: string }): Promise<string> {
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
