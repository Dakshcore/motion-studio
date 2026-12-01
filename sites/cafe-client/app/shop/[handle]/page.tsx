import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SafeHtml } from "@/components/SafeHtml";
import { connected, formatPrice, getProduct, getProductHandles } from "@/lib/shopify";

// Ask Shopify again at most every five minutes. Keep equal to REVALIDATE_SECONDS in lib/shopify.ts.
export const revalidate = 300;

// The first products are built with the site. Another product is built when first asked for.
export async function generateStaticParams() {
  return (await getProductHandles()).map((handle) => ({ handle }));
}

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params;
  const product = await getProduct(handle);
  return product ? { title: product.title, description: product.text.slice(0, 160) } : { title: "Not found" };
}

const buy = "button";

/*
  One product. Restyle it to the site. The description goes through <SafeHtml> and nothing
  else. A buy link is a plain link to Shopify's own checkout: keep its href as variant.buyUrl.
*/
export default async function Product({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const product = await getProduct(handle);
  if (!product) notFound();

  const single = product.variants.length === 1 ? product.variants[0] : null;
  const pictures = product.images.length ? product.images : product.image ? [product.image] : [];

  return (
    <main id="content" className="px-5 pt-10 pb-24 md:px-10 md:pt-16 md:pb-40">
      <p>
        <Link href="/shop" className="act inline-block py-3">
          All products
        </Link>
      </p>
      <article className={pictures.length ? "mt-6 grid gap-12 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" : "mt-6 max-w-[52rem]"}>
        {pictures.length ? (
        <div className="grid content-start gap-6">
          {pictures.map((image, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- the picture is served by Shopify
            <img key={image.src} src={image.src} alt={image.alt} width={image.width} height={image.height} loading={i ? "lazy" : undefined} decoding="async" className="h-auto w-full" />
          ))}
        </div>
        ) : null}

        <div>
          <h1 className="display text-[clamp(2.4rem,6vw,5.5rem)] leading-[0.98]">{product.title}</h1>
          <p className="mt-5 font-mono text-[18px]">
            {product.priceVaries ? "From " : ""}
            {formatPrice(product.price)}
          </p>

          <div className="mt-8">
            {!connected ? (
              <p className="label" role="note">
                Sample product. Buying is off until this site is connected to Shopify.
              </p>
            ) : single ? (
              single.buyUrl ? (
                <a href={single.buyUrl} className={buy}>
                  Buy now
                </a>
              ) : (
                <p className="label">{single.available ? "Not for sale here" : "Sold out"}</p>
              )
            ) : (
              <ul className="border-t border-line">
                {product.variants.map((variant) => (
                  <li key={variant.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line py-4">
                    <span>
                      {variant.title} <span className="font-mono text-[15px] text-muted">{formatPrice(variant.price)}</span>
                    </span>
                    {variant.buyUrl ? (
                      <a href={variant.buyUrl} className={buy} aria-label={`Buy ${product.title}, ${variant.title}`}>
                        Buy
                      </a>
                    ) : (
                      <span className="label">{variant.available ? "Not for sale here" : "Sold out"}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {connected ? <p className="mt-4 text-[14px] text-muted">Checkout opens on Shopify.</p> : null}
          </div>

          <SafeHtml
            html={product.html}
            className={[
              "mt-12 max-w-[60ch] text-[18px] leading-[1.6]",
              "[&_p]:mb-5 [&_h2]:mt-10 [&_h2]:mb-4 [&_h2]:text-[1.4rem] [&_h2]:leading-[1.15] [&_h2]:font-display [&_h2]:font-bold",
              "[&_h3]:mt-8 [&_h3]:mb-3 [&_h3]:text-[1.15rem] [&_h3]:font-semibold [&_h4]:mt-6 [&_h4]:mb-3 [&_h4]:font-semibold",
              "[&_a]:text-accent [&_a]:underline [&_a]:underline-offset-4",
              "[&_ul]:mb-5 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-5 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:mb-2",
              "[&_blockquote]:my-6 [&_blockquote]:border-l-2 [&_blockquote]:border-accent [&_blockquote]:pl-6 [&_blockquote]:text-muted",
              "[&_img]:my-6 [&_img]:h-auto [&_img]:max-w-full [&_hr]:my-8 [&_hr]:border-line",
              "[&_table]:my-6 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_td]:border [&_td]:border-line [&_td]:p-2 [&_th]:border [&_th]:border-line [&_th]:p-2 [&_th]:text-left",
            ].join(" ")}
          />
        </div>
      </article>
    </main>
  );
}
