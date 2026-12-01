import Link from "next/link";
import { connected, formatPrice, type ShopProduct } from "@/lib/shopify";

/* The list of products on /shop, set as a price list. A product's picture, when Shopify has one, sits small beside its name. */
export function ShopProductList({ products, more }: { products: ShopProduct[]; more: boolean }) {
  return (
    <main id="content" className="px-5 pt-16 pb-24 md:px-10 md:pt-24 md:pb-40">
      <h1 className="display text-[clamp(3rem,11vw,10rem)] leading-[0.9]">Shop</h1>
      {connected ? null : (
        <p className="label mt-6" role="note">
          Sample products. This site is not connected to Shopify yet.
        </p>
      )}

      {products.length ? (
        <ul className="mt-16 border-t border-ink md:mt-24">
          {products.map((product, i) => (
            <li key={product.id} className="border-b border-line">
              <article className="grid grid-cols-[2.5rem_1fr] items-center gap-x-4 py-6 md:grid-cols-[6rem_minmax(0,7fr)_minmax(0,3fr)_8rem] md:gap-x-10">
                <p className="label">{String(i + 1).padStart(2, "0")}</p>
                <h2 className="display text-[clamp(1.5rem,3.4vw,3rem)] leading-[1.05]">
                  <Link href={`/shop/${product.handle}`} className="inline-block py-2 underline-offset-[6px] hover:underline">
                    {product.title}
                  </Link>
                </h2>
                <p className="col-start-2 font-mono text-[15px] text-muted md:col-start-3">
                  {product.priceVaries ? "From " : ""}
                  {formatPrice(product.price)}
                  {product.available ? "" : " / Sold out"}
                </p>
                {product.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- the picture is served by Shopify
                  <img
                    src={product.image.src}
                    alt={product.image.alt}
                    width={product.image.width}
                    height={product.image.height}
                    loading="lazy"
                    decoding="async"
                    className="col-start-2 mt-4 aspect-[4/5] h-auto w-32 object-cover md:col-start-4 md:mt-0 md:w-full"
                  />
                ) : null}
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-16 text-muted">No products yet.</p>
      )}

      {more ? <p className="mt-10 font-mono text-[14px] text-muted">The store has more products than this page shows.</p> : null}
    </main>
  );
}
