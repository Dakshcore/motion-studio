/* The contact form's rate limit. Plain code with no imports, so it can be tested on its own.

   Two counts, both over ten minutes: three sends per visitor address, and thirty for the whole
   site. The second one matters when the address cannot be trusted or is missing: a script that
   lies about its address still runs into it.

   The counts live in this server's memory. On a host that runs many copies each copy counts on
   its own, so this slows a flood but does not stop a determined one. A busy site should add
   the host's own rate limit or a shared store. */

export const WINDOW_MS = 10 * 60 * 1000;
export const MAX_PER_VISITOR = 3;
export const MAX_FOR_SITE = 30;
export const MAX_TRACKED = 5000;

const perVisitor = new Map<string, number[]>();
let forSite: number[] = [];

/** The visitor's address as the host reports it, or "unknown".
    A visitor can write anything into x-forwarded-for, so the first entry is never used.
    x-real-ip and x-vercel-forwarded-for are set by the host. Failing those, the last entry of
    x-forwarded-for is the one the nearest proxy added. */
export function visitorKey(header: (name: string) => string | null) {
  const direct = header("x-real-ip") ?? header("x-vercel-forwarded-for");
  const hops = (header("x-forwarded-for") ?? "").split(",");
  const address = (direct ?? hops[hops.length - 1] ?? "").trim().slice(0, 64);
  return address || "unknown";
}

/** True when this send must be refused. A send that is allowed is counted. */
export function limited(key: string, now = Date.now()) {
  const fresh = (times: number[]) => times.filter((t) => now - t < WINDOW_MS);

  forSite = fresh(forSite);
  const recent = fresh(perVisitor.get(key) ?? []);
  // Put the key back at the end, so the map stays in order of last use.
  perVisitor.delete(key);
  if (recent.length) perVisitor.set(key, recent);

  if (recent.length >= MAX_PER_VISITOR || forSite.length >= MAX_FOR_SITE) return true;

  recent.push(now);
  perVisitor.set(key, recent);
  forSite.push(now);

  // Full: drop the visitor seen longest ago. Never empty the whole map, or a flood of made-up
  // addresses would wipe everyone's count.
  while (perVisitor.size > MAX_TRACKED) {
    const oldest = perVisitor.keys().next().value;
    if (oldest === undefined) break;
    perVisitor.delete(oldest);
  }
  return false;
}

/** For tests only. */
export function resetLimit() {
  perVisitor.clear();
  forSite = [];
}
