import Link from "next/link";
import { Pour } from "@/components/Pour";
import { LineReveal } from "@/motion";
import { connected, formatPrice, getProducts } from "@/lib/shopify";

// Ask Shopify again at most every five minutes. Keep equal to REVALIDATE_SECONDS in lib/shopify.ts.
export const revalidate = 300;

export default async function Home() {
  const { products } = await getProducts(4);

  return (
    <main id="content">
      {/* Hero: type only. The line is the client's, in the client's own nouns. */}
      <section className="px-5 pt-16 pb-24 md:px-10 md:pt-24 md:pb-40">
        <p className="label">[CLIENT: city and neighbourhood]</p>
        <LineReveal as="h1" trigger="load" className="display mt-6 max-w-[17ch] text-[clamp(2.5rem,7.4vw,7rem)] leading-[0.96]">
          [CLIENT: what the cafe is, in about six words]
        </LineReveal>
        <div className="mt-10 grid gap-8 md:mt-16 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-end">
          <p className="max-w-[44ch] text-[20px] leading-[1.5]">[CLIENT: two sentences on what a visitor finds here]</p>
          <p className="flex flex-wrap items-center gap-x-8 gap-y-4 md:justify-end">
            <Link href="/shop" className="button">
              Shop
            </Link>
            <Link href="/menu" className="act inline-block py-3">
              Read the menu
            </Link>
          </p>
        </div>
      </section>

      <Pour />

      {/* What is served: a short list set as type, not cards. */}
      <section className="grid gap-10 px-5 py-24 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] md:px-10 md:py-40">
        <div>
          <LineReveal as="h2" className="display text-[clamp(1.8rem,3.4vw,3rem)] leading-[1.02]">
            On the counter
          </LineReveal>
          <p className="mt-4">
            <Link href="/menu" className="act inline-block py-3">
              The full menu
            </Link>
          </p>
        </div>
        <ol className="border-t border-ink">
          <li className="grid grid-cols-[3rem_1fr] items-baseline border-b border-line py-6">
            <span className="label">01</span>
            <span className="display text-[clamp(1.5rem,3.2vw,2.8rem)] leading-[1.05]">[CLIENT: first thing the cafe is known for]</span>
          </li>
          <li className="grid grid-cols-[3rem_1fr] items-baseline border-b border-line py-6">
            <span className="label">02</span>
            <span className="display text-[clamp(1.5rem,3.2vw,2.8rem)] leading-[1.05]">[CLIENT: second thing the cafe is known for]</span>
          </li>
          <li className="grid grid-cols-[3rem_1fr] items-baseline border-b border-line py-6">
            <span className="label">03</span>
            <span className="display text-[clamp(1.5rem,3.2vw,2.8rem)] leading-[1.05]">[CLIENT: third thing the cafe is known for]</span>
          </li>
        </ol>
      </section>

      {/* From the shop: the first products Shopify lists, as a price list. */}
      <section className="border-t border-line px-5 py-24 md:px-10 md:py-32">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 className="display text-[clamp(1.8rem,3.4vw,3rem)] leading-[1.02]">From the shop</h2>
          <Link href="/shop" className="act inline-block py-3">
            All products
          </Link>
        </div>
        {connected ? null : (
          <p className="label mt-4" role="note">
            Sample products. This site is not connected to Shopify yet.
          </p>
        )}
        {products.length ? (
          <ul className="mt-10 border-t border-ink md:ml-[33.333%]">
            {products.map((product) => (
              <li key={product.id} className="flex flex-wrap items-baseline justify-between gap-x-8 border-b border-line">
                <Link href={`/shop/${product.handle}`} className="inline-block py-5 text-[22px] leading-[1.25] underline-offset-4 hover:underline">
                  {product.title}
                </Link>
                <span className="pb-5 font-mono text-[15px] text-muted md:pb-0">
                  {product.priceVaries ? "From " : ""}
                  {formatPrice(product.price)}
                  {product.available ? "" : " / Sold out"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-10 text-muted">No products yet.</p>
        )}
      </section>

      {/* Visit strip. */}
      <section className="border-t border-line px-5 py-24 md:px-10 md:py-32">
        <h2 className="label">Visit</h2>
        <p className="display mt-4 max-w-[22ch] text-[clamp(2rem,5.4vw,5rem)] leading-[1]">[CLIENT: street address]</p>
        <dl className="mt-12 grid gap-8 md:grid-cols-3">
          <div className="border-t border-ink pt-4">
            <dt className="label">Open</dt>
            <dd className="mt-2">[CLIENT: opening hours for each day]</dd>
          </div>
          <div className="border-t border-ink pt-4">
            <dt className="label">Map</dt>
            <dd className="mt-2">[CLIENT: map link]</dd>
          </div>
          <div className="border-t border-ink pt-4">
            <dt className="label">More</dt>
            <dd className="mt-2">
              <Link href="/visit" className="act inline-block py-2">
                How to get here
              </Link>
            </dd>
          </div>
        </dl>
      </section>
    </main>
  );
}
