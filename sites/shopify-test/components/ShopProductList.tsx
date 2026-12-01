import Link from "next/link";
import { connected, formatPrice, type ShopProduct } from "@/lib/shopify";

/* The list of products on /shop. Restyle it to the site; keep the links. */
export function ShopProductList({ products, more }: { products: ShopProduct[]; more: boolean }) {
  return (
    <main className="mx-auto max-w-[72rem] px-5 pt-32 pb-24 md:px-10">
      <h1 className="display text-[clamp(2.4rem,7vw,6rem)] leading-[0.96] uppercase">Shop</h1>
      {connected ? null : (
        <p className="label mt-6" role="note">
          Sample products. This site is not connected to Shopify yet.
        </p>
      )}

      {products.length ? (
        <ul className="mt-16 grid gap-x-10 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <li key={product.id} className="border-t border-line pt-6">
              <article>
                {product.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- the picture is served by Shopify
                  <img
                    src={product.image.src}
                    alt={product.image.alt}
                    width={product.image.width}
                    height={product.image.height}
                    loading="lazy"
                    decoding="async"
                    className="mb-6 aspect-[4/5] h-auto w-full object-cover"
                  />
                ) : null}
                <h2 className="text-[clamp(1.25rem,2vw,1.6rem)] leading-[1.15] font-semibold">
                  <Link href={`/shop/${product.handle}`} className="inline-block py-3 underline-offset-4 hover:underline">
                    {product.title}
                  </Link>
                </h2>
                <p className="mt-1 font-mono text-[15px] text-muted">
                  {product.priceVaries ? "From " : ""}
                  {formatPrice(product.price)}
                  {product.available ? "" : " / Sold out"}
                </p>
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-16 text-[18px] text-muted">No products yet.</p>
      )}

      {more ? <p className="mt-20 border-t border-line pt-6 font-mono text-[14px] text-muted">The store has more products than this page shows.</p> : null}
    </main>
  );
}
