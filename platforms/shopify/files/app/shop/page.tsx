import type { Metadata } from "next";
import { ShopProductList } from "@/components/ShopProductList";
import { getProducts } from "@/lib/shopify";

// Ask Shopify again at most every five minutes. Keep equal to REVALIDATE_SECONDS in lib/shopify.ts.
export const revalidate = 300;

export const metadata: Metadata = { title: "Shop" };

export default async function Shop() {
  const { products, more } = await getProducts();
  return <ShopProductList products={products} more={more} />;
}
