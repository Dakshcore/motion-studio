import path from "node:path";
import { spawnSync } from "node:child_process";
import { validSiteName } from "../new/brief-schema";

/*
  The review desk of a site. All the logic lives in scripts/review.mjs (and review-lib.mjs),
  so the command line and this page cannot disagree. This file only calls that script and
  types what comes back.
*/

/** "route" is set when the note is about a page other than the home page. */
export type Note = { id: string; pass: string; x: number; y: number; text: string; block: string; resolved: boolean; route?: string; source?: string };
export type Placeholder = { id: string; block: string; need: string; status: string; resolvedBy?: string; resolvedAt?: string; source?: { file: string; importedAt: string } };
export type BlockBox = { block: string; x: number; y: number; w: number; h: number };
export type QaPass = { id: string; pass: boolean; failures?: string[]; screenshot: string; blocks?: BlockBox[] };
/** One page other than the home page, with its own four passes. */
export type QaPage = { route: string; slug: string; pass: boolean; passes: QaPass[] };
export type Run = { kind?: string; job?: string; state: string; reason?: string; qaPass: boolean | null; cost: number; costReported?: boolean; costEstimated?: number; answers?: number; toolResults?: number; duration: number; turns: number; finished: string };
export type Change = { file: string; block: string; lines: string; inScope: boolean; why: string };

export type ReviewState = {
  ok: true;
  name: string;
  readOnly: boolean;
  review: {
    status: "draft" | "in-review" | "fixes-requested" | "approved" | "published";
    notes: Note[];
    approvals: { ts: string; action: string }[];
    fixJobs: { id: string; ts: string; state: string; flagged?: string[] }[];
  };
  qa: { pass: boolean; checked?: string; error?: string; stale?: { since: string; reason: string }; passes?: QaPass[]; pages?: QaPage[]; routesSkipped?: string[] } | null;
  problems: { pass: string; kind: string; block: string; text: string }[];
  placeholders: Placeholder[];
  blocksUsed: string[];
  history: Run[];
  totalCost: number;
  /** Estimated cost of the runs that were cut off and reported none. */
  totalEstimated: number;
  diff: { base: string; files: { file: string; added: number; removed: number }[]; error: string };
  gates: { qaPass: boolean; qaStale?: boolean; openPlaceholders: number; openNotes: number; reasons: string[]; canApprove: boolean };
  job: { kind?: string; state: string; phase: string; turns: number; answers?: number; toolResults?: number; cost: number; costEstimated?: number; last: string; reason?: string; limits?: { maxTurns: number; maxCostUsd: number; maxMinutes: number } } | null;
  jobRunning: boolean;
  scope: { job: string; flagged: string[]; changes: Change[]; outside: Change[]; serverFiles?: { file: string; why: string }[]; serverReview?: string; warning: boolean; limits: string; visual?: Visual | null; visualWarnings?: { pass: string; block: string; key: string; share: number; why: string }[] } | null;
};

export type VisualBlock = { key: string; block: string; share: number; flagged: boolean; changed: boolean; kind?: "pixels" | "moved" | ""; moved?: { dx: number; dy: number; dw: number; dh: number } | null; warn: boolean; why: string; before: string; after: string };
export type Visual = { ok: boolean; error: string; threshold: number; passes: { id: string; error?: string; blocks: VisualBlock[] }[] };

export type Answer = { ok: boolean; error?: string };

const root = () => path.join(process.cwd(), "..");

/** Runs one review command. No shell, a fixed script, and a name that passed the pattern. */
export function review<T = Answer>(command: string, name: string, args: string[] = [], input?: string, script = "review.mjs"): T | { ok: false; error: string } {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) return { ok: false, error: "This only works in the local studio." };
  if (!validSiteName(name)) return { ok: false, error: "That site does not exist." };
  const run = spawnSync(process.execPath, [path.join(root(), "scripts", script), command, name, ...args], {
    cwd: root(),
    encoding: "utf8",
    windowsHide: true,
    input: input ?? "",
    maxBuffer: 32 * 1024 * 1024,
  });
  try {
    return JSON.parse((run.stdout || "").trim().split("\n").pop() || "");
  } catch {
    return { ok: false, error: (run.stderr || "The review command failed.").trim().slice(0, 300) };
  }
}

/** The site's folder, for the two content actions. The name has passed the pattern. */
export const siteFolder = (name: string) => path.join(root(), "sites", name);
