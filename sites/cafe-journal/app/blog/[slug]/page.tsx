import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WpContent } from "@/components/WpContent";
import { formatDate, getPost, getPostSlugs } from "@/lib/wordpress";

// Ask WordPress again at most every five minutes. Keep equal to REVALIDATE_SECONDS in lib/wordpress.ts.
export const revalidate = 300;

// The newest posts are built with the site. A later post is built when first asked for.
export async function generateStaticParams() {
  return (await getPostSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  return post ? { title: post.title, description: post.excerpt.slice(0, 160) } : { title: "Not found" };
}

/* One post. Restyle it to the site. The post's HTML goes through <WpContent> and nothing else. */
export default async function Post({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();

  return (
    <main id="content" className="px-5 pt-10 pb-24 md:px-10 md:pt-16 md:pb-40">
      <div className="max-w-[46rem]">
      <p>
        <Link href="/blog" className="act inline-block py-3">
          All posts
        </Link>
      </p>
      <article>
        <h1 className="display mt-6 text-[clamp(2.2rem,6vw,5rem)] leading-[0.98]">{post.title}</h1>
        {post.date || post.author ? (
          <p className="label mt-6">
            {post.date ? <time dateTime={post.date}>{formatDate(post.date)}</time> : null}
            {post.date && post.author ? " / " : null}
            {post.author ?? null}
          </p>
        ) : null}
        {post.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- the picture is served by the client's WordPress
          <img src={post.image.src} alt={post.image.alt} width={post.image.width} height={post.image.height} className="mt-10 h-auto w-full" />
        ) : null}
        <WpContent
          html={post.html}
          className={[
            "mt-12 max-w-[62ch] text-[18px] leading-[1.65]",
            "[&_p]:mb-6 [&_h2]:mt-14 [&_h2]:mb-5 [&_h2]:text-[1.7rem] [&_h2]:leading-[1.15] [&_h2]:font-display [&_h2]:font-bold",
            "[&_h3]:mt-10 [&_h3]:mb-4 [&_h3]:text-[1.3rem] [&_h3]:font-display [&_h3]:font-bold [&_h4]:mt-8 [&_h4]:mb-3 [&_h4]:font-semibold",
            "[&_a]:text-accent [&_a]:underline [&_a]:underline-offset-4",
            "[&_ul]:mb-6 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:mb-2",
            "[&_blockquote]:my-8 [&_blockquote]:border-l-2 [&_blockquote]:border-accent [&_blockquote]:pl-6 [&_blockquote]:text-muted",
            "[&_img]:my-8 [&_img]:h-auto [&_img]:max-w-full [&_figcaption]:mt-[-1rem] [&_figcaption]:mb-8 [&_figcaption]:text-[14px] [&_figcaption]:text-muted",
            "[&_hr]:my-10 [&_hr]:border-line [&_code]:font-mono [&_code]:text-[0.92em] [&_pre]:my-8 [&_pre]:overflow-x-auto [&_pre]:border [&_pre]:border-line [&_pre]:p-4",
            "[&_table]:my-8 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_td]:border [&_td]:border-line [&_td]:p-2 [&_th]:border [&_th]:border-line [&_th]:p-2 [&_th]:text-left",
          ].join(" ")}
        />
      </article>
      </div>
    </main>
  );
}
