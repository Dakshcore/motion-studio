"use server";

import path from "node:path";
import { spawnSync } from "node:child_process";
import { revalidatePath } from "next/cache";

/* Runs `npm run queue -- prune`. Queued and running jobs are never removed. */
export async function pruneQueue(): Promise<void> {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) return;
  const root = path.join(process.cwd(), "..");
  spawnSync(process.execPath, [path.join(root, "scripts", "queue.mjs"), "prune"], { cwd: root, encoding: "utf8", windowsHide: true });
  revalidatePath("/");
}
