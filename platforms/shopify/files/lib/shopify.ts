import { cache } from "react";
import site from "../site.config.json";
import sample from "./shopify-sample.json";
import { plainText } from "./safe-html";

/*
  Reads products from the client's Shopify store over its Storefront API
  (<store>/api/<version>/graphql.json). Server only: call these from server components.

  The store's address is "shopify.url" in site.config.json. The owner sets it from the studio
  with "npm run platform -- <name> --url <store>.myshopify.com". While it is empty, the
  functions return the sample products in shopify-sample.json and "connected" is false.

  No key, token or login is used: Shopify answers questions about products without one.
  The site never takes payment. A buy link opens Shopify's own cart and checkout with the
  chosen item in it (<store>/cart/<variant>:1).

  A page asks Shopify again at most every REVALIDATE_SECONDS, so a change in Shopify shows
  on the site within that time, with no new deploy.
*/

const base = site.shopify.url.replace(/\/+$/, "");

export const connected = base !== "";
/** Keep this equal to "export const revalidate" in the pages that read Shopify. */
export const REVALIDATE_SECONDS = 300;
/** Shopify keeps a version for about a year. Keep equal to SHOPIFY_API_VERSION in the studio's scripts/platform-lib.mjs. */
export const API_VERSION = "2026-10";

export type ShopMoney = { amount: number; currency: string };
export type ShopImage = { src: string; alt: string; width?: number; height?: number };
export type ShopVariant = {
  id: string;
  /** "Default Title" when the product has no options. */
  title: string;
  available: boolean;
  price: ShopMoney;
  /** Opens Shopify's checkout with one of this item. "" when sold out, not connected, or the id has no number. */
  buyUrl: string;
};
export type ShopProduct = {
  id: string;
  handle: string;
  /** Plain text. */
  title: string;
  /** The description as plain text. */
  text: string;
  /** The description as Shopify HTML. Show it with <SafeHtml html={product.html} /> only. */
  html: string;
  available: boolean;
  image?: ShopImage;
  images: ShopImage[];
  /** The lowest price. */
  price: ShopMoney;
  /** True when the variants do not all cost the same. */
  priceVaries: boolean;
  /** Empty in a list from getProducts. Filled by getProduct. */
  variants: ShopVariant[];
};

type RawMoney = { amount?: string; currencyCode?: string };
type RawImage = { url?: string; altText?: string | null; width?: number | null; height?: number | null };
type RawVariant = { id?: string; title?: string; availableForSale?: boolean; price?: RawMoney };
type RawProduct = {
  id?: string;
  handle?: string;
  title?: string;
  descriptionHtml?: string;
  availableForSale?: boolean;
  featuredImage?: RawImage | null;
  images?: { nodes?: RawImage[] };
  priceRange?: { minVariantPrice?: RawMoney; maxVariantPrice?: RawMoney };
  variants?: { nodes?: RawVariant[] };
};

const toMoney = (raw?: RawMoney): ShopMoney => ({ amount: Number(raw?.amount) || 0, currency: /^[A-Z]{3}$/.test(raw?.currencyCode ?? "") ? String(raw?.currencyCode) : "USD" });

function toImage(raw?: RawImage | null): ShopImage | undefined {
  const src = raw?.url ?? "";
  if (!/^https?:\/\//i.test(src)) return undefined;
  return { src, alt: raw?.altText ?? "", width: raw?.width ?? undefined, height: raw?.height ?? undefined };
}

function toVariant(raw: RawVariant): ShopVariant {
  const id = String(raw.id ?? "");
  const available = raw.availableForSale === true;
  // Shopify's cart address wants the number at the end of "gid://shopify/ProductVariant/123".
  const number = /\/ProductVariant\/(\d+)(?:\?.*)?$/.exec(id)?.[1];
  return {
    id,
    title: String(raw.title ?? ""),
    available,
    price: toMoney(raw.price),
    buyUrl: connected && available && number ? `${base}/cart/${number}:1` : "",
  };
}

function toProduct(raw: RawProduct): ShopProduct {
  const html = raw.descriptionHtml ?? "";
  const min = toMoney(raw.priceRange?.minVariantPrice);
  const max = toMoney(raw.priceRange?.maxVariantPrice);
  const images = (raw.images?.nodes ?? []).map(toImage).filter((image): image is ShopImage => !!image);
  return {
    id: String(raw.id ?? ""),
    handle: String(raw.handle ?? ""),
    title: String(raw.title ?? ""),
    text: plainText(html).replace(/\s+/g, " ").trim(),
    html,
    available: raw.availableForSale === true,
    image: toImage(raw.featuredImage) ?? images[0],
    images,
    price: min,
    priceVaries: max.amount > min.amount,
    variants: (raw.variants?.nodes ?? []).map(toVariant),
  };
}

const LIST_FIELDS = `id handle title availableForSale descriptionHtml
  featuredImage { url(transform: { maxWidth: 900 }) altText width height }
  priceRange { minVariantPrice { amount currencyCode } maxVariantPrice { amount currencyCode } }`;
const PRODUCT_FIELDS = `id handle title availableForSale descriptionHtml
  featuredImage { url(transform: { maxWidth: 1600 }) altText width height }
  images(first: 8) { nodes { url(transform: { maxWidth: 1600 }) altText width height } }
  priceRange { minVariantPrice { amount currencyCode } maxVariantPrice { amount currencyCode } }
  variants(first: 50) { nodes { id title availableForSale price { amount currencyCode } } }`;

async function api<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const ask = () =>
    fetch(`${base}/api/${API_VERSION}/graphql.json`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ query, variables }),
      next: { revalidate: REVALIDATE_SECONDS },
    });
  // A busy store refuses now and then (429, 5xx). Ask again twice, a little later each time.
  let res = await ask();
  for (let tries = 1; tries < 3 && (res.status === 429 || res.status >= 500); tries++) {
    const asked = Number(res.headers.get("retry-after"));
    await new Promise((resolve) => setTimeout(resolve, Math.min(10, Number.isFinite(asked) && asked > 0 ? asked : tries * 2) * 1000));
    res = await ask();
  }
  if (!res.ok) throw new Error(`Shopify answered ${res.status}.`);
  const body = (await res.json()) as { data?: T; errors?: Array<{ message?: string }> };
  if (body.errors?.length || !body.data) throw new Error(`Shopify refused the question: ${body.errors?.[0]?.message ?? "no data"}`);
  return body.data;
}

/** A price as text, for example "$250.00". */
export function formatPrice(money: ShopMoney, locale = "en"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: money.currency }).format(money.amount);
}

/**
 * The store's products, in Shopify's own order, up to "limit" (1 to 100).
 * "more" is true when the store has products past the limit.
 */
export async function getProducts(limit = 48): Promise<{ products: ShopProduct[]; more: boolean }> {
  const first = Math.min(100, Math.max(1, Math.floor(limit)));
  if (!connected) {
    const all = (sample as RawProduct[]).map(toProduct);
    return { products: all.slice(0, first), more: all.length > first };
  }
  const data = await api<{ products?: { nodes?: RawProduct[]; pageInfo?: { hasNextPage?: boolean } } }>(
    `query Products($first: Int!) { products(first: $first) { pageInfo { hasNextPage } nodes { ${LIST_FIELDS} } } }`,
    { first },
  );
  return { products: (data.products?.nodes ?? []).map(toProduct), more: data.products?.pageInfo?.hasNextPage === true };
}

/**
 * One product by its handle (the last part of its address in Shopify), with its variants, or null.
 * A page asks twice (for its title and for its body): "cache" makes that one request.
 */
export const getProduct = cache(async (handle: string): Promise<ShopProduct | null> => {
  if (!connected) {
    const raw = (sample as RawProduct[]).find((p) => p.handle === handle);
    return raw ? toProduct(raw) : null;
  }
  const data = await api<{ product?: RawProduct | null }>(`query Product($handle: String!) { product(handle: $handle) { ${PRODUCT_FIELDS} } }`, { handle });
  return data.product ? toProduct(data.product) : null;
});

/**
 * The handles of the first products, for building their pages ahead of time. The others are
 * built when first asked for. Keep the number small: every one is a request to Shopify
 * during the build.
 */
export async function getProductHandles(limit = 24): Promise<string[]> {
  if (!connected) return (sample as RawProduct[]).map((p) => String(p.handle ?? ""));
  const first = Math.min(100, Math.max(1, Math.floor(limit)));
  const data = await api<{ products?: { nodes?: Array<{ handle?: string }> } }>(`query Handles($first: Int!) { products(first: $first) { nodes { handle } } }`, { first });
  return (data.products?.nodes ?? []).map((p) => String(p.handle ?? "")).filter(Boolean);
}
