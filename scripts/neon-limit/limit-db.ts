import { createHmac } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { limited, MAX_FOR_SITE, MAX_PER_VISITOR, WINDOW_MS } from "./limit";

/* The contact form's rate limit, counted in a Neon Postgres database instead of this server's
   memory, so every copy of the site shares one count and a restart does not reset it.
   Added by `npm run neon-limit -- <name>` in the studio. It runs only on the server.

   One setting in the host's environment (Vercel: Project, Settings, Environment Variables):
     DATABASE_URL   the connection string from the Neon project
   Never write it into a file that is committed, and never prefix it NEXT_PUBLIC_.

   What is stored: one row per send that was let through, with a time and a keyed hash of the
   visitor's address. Never the address itself, and nothing the visitor typed. Rows older than
   the ten-minute window are deleted on the next send.

   Without DATABASE_URL, or when the database does not answer in four seconds, the count falls
   back to the one in memory (limit.ts), so the form keeps working and stays limited.

   Two sends that arrive in the same instant can both be let through at the edge of a limit.
   The limits are the ones in limit.ts: per visitor and for the whole site. */

const TIMEOUT_MS = 4000;
const WINDOW_SECONDS = Math.round(WINDOW_MS / 1000);

/** The address as a keyed hash. The key is the connection string, which only the server has. */
const hashed = (key: string, secret: string) => createHmac("sha256", secret).update(key).digest("hex");

let ready: Promise<void> | null = null;

async function shared(url: string, key: string) {
  const sql = neon(url);
  // The table is made once per running copy of the site.
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS contact_hits (key text NOT NULL, at timestamptz NOT NULL DEFAULT now())`;
    await sql`CREATE INDEX IF NOT EXISTS contact_hits_at ON contact_hits (at)`;
  })();
  try {
    await ready;
  } catch (error) {
    ready = null;
    throw error;
  }

  const id = hashed(key, url);
  // One statement: drop old rows, count this visitor and the whole site inside the window,
  // and add a row only when both counts are under their limits.
  const rows = await sql`
    WITH gone AS (
      DELETE FROM contact_hits WHERE at < now() - ${WINDOW_SECONDS}::int * interval '1 second'
    ),
    counts AS (
      SELECT count(*) FILTER (WHERE key = ${id}::text) AS mine, count(*) AS everyone
      FROM contact_hits
      WHERE at >= now() - ${WINDOW_SECONDS}::int * interval '1 second'
    ),
    added AS (
      INSERT INTO contact_hits (key)
      SELECT ${id}::text FROM counts
      WHERE mine < ${MAX_PER_VISITOR}::int AND everyone < ${MAX_FOR_SITE}::int
      RETURNING 1
    )
    SELECT count(*)::int AS added FROM added`;
  return Number(rows[0]?.added ?? 0) === 0;
}

/** True when this send must be refused. A send that is allowed is counted. */
export async function rateLimit(key: string) {
  const url = process.env.DATABASE_URL;
  if (!url) return limited(key);

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      shared(url, key),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
      }),
    ]);
  } catch {
    // Never log the error itself: it can hold the connection string.
    console.error("Contact form: the shared rate limit did not answer. Counting in memory for this send.");
    return limited(key);
  } finally {
    clearTimeout(timer);
  }
}
