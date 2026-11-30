import { cache } from "react";
import site from "../site.config.json";
import sample from "./wordpress-sample.json";
import { plainText } from "./safe-html";

/*
  Reads posts and pages from the client's WordPress over its public REST API
  (<address>/wp-json/wp/v2). Server only: call these from server components.

  The address is "wordpress.url" in site.config.json. The owner sets it from the studio with
  "npm run platform -- <name> --url <address>". While it is empty, the functions return the
  sample posts in wordpress-sample.json and "connected" is false.

  Only published, public content is read. No login, key or password is used or needed.
  A page asks WordPress again at most every REVALIDATE_SECONDS, so an edit in WordPress
  shows on the site within that time, with no new deploy.
*/

const base = site.wordpress.url.replace(/\/+$/, "");

export const connected = base !== "";
/** Keep this equal to "export const revalidate" in the pages that read WordPress. */
export const REVALIDATE_SECONDS = 300;

export type WpImage = { src: string; alt: string; width?: number; height?: number };
export type WpPost = {
  id: number;
  slug: string;
  /** ISO time in UTC, or "" when WordPress gave none. */
  date: string;
  /** Plain text. */
  title: string;
  /** Plain text. */
  excerpt: string;
  /** WordPress HTML. Show it with <WpContent html={post.html} /> only. */
  html: string;
  image?: WpImage;
  author?: string;
};
export type WpPage = { id: number; slug: string; title: string; html: string };

type Rendered = { rendered?: string };
type RawMedia = { source_url?: string; alt_text?: string; media_details?: { width?: number; height?: number } };
type RawPost = {
  id?: number;
  slug?: string;
  date_gmt?: string;
  title?: Rendered;
  excerpt?: Rendered;
  content?: Rendered & { protected?: boolean };
  _embedded?: { "wp:featuredmedia"?: RawMedia[]; author?: Array<{ name?: string }> };
};

// WordPress lists a post that has a password, with its title and no body. It is left out.
const open = (raw: RawPost) => raw.content?.protected !== true;

// WordPress writes a slug with other than Latin letters as %e4%bd%a0. The address of a page
// holds it decoded, so both forms are read as the same slug.
function decodeSlug(slug: string): string {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

function toPost(raw: RawPost): WpPost {
  const media = raw._embedded?.["wp:featuredmedia"]?.[0];
  const src = media?.source_url ?? "";
  const author = raw._embedded?.author?.[0]?.name;
  return {
    id: Number(raw.id) || 0,
    slug: String(raw.slug ?? ""),
    date: raw.date_gmt ? `${raw.date_gmt}Z` : "",
    title: plainText(raw.title?.rendered ?? ""),
    excerpt: plainText(raw.excerpt?.rendered ?? ""),
    html: raw.content?.rendered ?? "",
    image: /^https?:\/\//i.test(src) ? { src, alt: media?.alt_text ?? "", width: media?.media_details?.width, height: media?.media_details?.height } : undefined,
    author: author ? String(author) : undefined,
  };
}

const toPage = (raw: RawPost): WpPage => ({
  id: Number(raw.id) || 0,
  slug: String(raw.slug ?? ""),
  title: plainText(raw.title?.rendered ?? ""),
  html: raw.content?.rendered ?? "",
});

async function api(route: string, params: Record<string, string | number>): Promise<{ rows: RawPost[]; totalPages: number }> {
  const url = new URL(`${base}/wp-json/wp/v2/${route}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  // A busy WordPress, or one behind a rate limit, refuses now and then (429, 5xx). Ask again
  // twice, a little later each time, before giving up.
  let res = await fetch(url, { headers: { accept: "application/json" }, next: { revalidate: REVALIDATE_SECONDS } });
  for (let tries = 1; tries < 3 && (res.status === 429 || res.status >= 500); tries++) {
    const asked = Number(res.headers.get("retry-after"));
    await new Promise((resolve) => setTimeout(resolve, Math.min(10, Number.isFinite(asked) && asked > 0 ? asked : tries * 2) * 1000));
    res = await fetch(url, { headers: { accept: "application/json" }, next: { revalidate: REVALIDATE_SECONDS } });
  }
  // WordPress answers 400 for a page number past the last one.
  if (res.status === 400 && Number(params.page) > 1) return { rows: [], totalPages: 0 };
  if (!res.ok) throw new Error(`WordPress answered ${res.status} for ${route}.`);
  const rows: unknown = await res.json();
  if (!Array.isArray(rows)) throw new Error(`WordPress did not send a list for ${route}.`);
  return { rows: rows as RawPost[], totalPages: Number(res.headers.get("x-wp-totalpages")) || 1 };
}

/** The date of a post as text, for example "3 January 2026". "" when there is no date. */
export function formatDate(iso: string, locale = "en-GB"): string {
  const time = Date.parse(iso);
  return Number.isFinite(time) ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(time) : "";
}

/** One page of posts, newest first. "page" starts at 1. "perPage" is 1 to 100. */
export async function getPosts({ page = 1, perPage = 12 }: { page?: number; perPage?: number } = {}): Promise<{ posts: WpPost[]; totalPages: number }> {
  const size = Math.min(100, Math.max(1, Math.floor(perPage)));
  const at = Math.max(1, Math.floor(page));
  if (!connected) {
    const all = (sample as RawPost[]).map(toPost);
    return { posts: all.slice((at - 1) * size, at * size), totalPages: Math.max(1, Math.ceil(all.length / size)) };
  }
  const { rows, totalPages } = await api("posts", { per_page: size, page: at, _embed: 1 });
  return { posts: rows.filter(open).map(toPost), totalPages };
}

/**
 * One post by its slug, or null. A page asks twice (for its title and for its body):
 * "cache" makes that one request.
 */
export const getPost = cache(async (given: string): Promise<WpPost | null> => {
  const slug = decodeSlug(given);
  if (!connected) return (sample as RawPost[]).map(toPost).find((p) => decodeSlug(p.slug) === slug) ?? null;
  const { rows } = await api("posts", { slug, per_page: 1, _embed: 1 });
  return rows[0] && open(rows[0]) ? toPost(rows[0]) : null;
});

/**
 * The slugs of the newest posts, for building their pages ahead of time. Older posts are
 * built when first asked for. Keep the number small: every one is a request to WordPress
 * during the build, and a host with a rate limit refuses a build that asks for hundreds.
 */
export async function getPostSlugs(limit = 24): Promise<string[]> {
  if (!connected) return (sample as RawPost[]).map((p) => decodeSlug(String(p.slug ?? "")));
  const slugs: string[] = [];
  for (let page = 1; slugs.length < limit; page++) {
    const { rows, totalPages } = await api("posts", { per_page: Math.min(100, Math.max(1, limit)), page, _fields: "slug,content.protected" });
    for (const row of rows) if (row.slug && open(row)) slugs.push(decodeSlug(String(row.slug)));
    if (page >= totalPages || rows.length === 0) break;
  }
  return slugs.slice(0, limit);
}

/** One WordPress page (not a post) by its slug, or null. Always null while not connected. */
export async function getPage(slug: string): Promise<WpPage | null> {
  if (!connected) return null;
  const { rows } = await api("pages", { slug, per_page: 1 });
  return rows[0] && open(rows[0]) ? toPage(rows[0]) : null;
}
