import Link from "next/link";
import { connected, formatDate, type WpPost } from "@/lib/wordpress";

export const POSTS_PER_PAGE = 12;

/* The list of posts on /blog and /blog/page/<n>, set as a dated list. A post's picture, when WordPress has one, sits small beside it. */
export function WpPostList({ posts, page, totalPages }: { posts: WpPost[]; page: number; totalPages: number }) {
  return (
    <main id="content" className="px-5 pt-16 pb-24 md:px-10 md:pt-24 md:pb-40">
      <h1 className="display text-[clamp(3rem,11vw,10rem)] leading-[0.9]">Journal</h1>
      {connected ? null : (
        <p className="label mt-6" role="note">
          Sample posts. This site is not connected to WordPress yet.
        </p>
      )}

      {posts.length ? (
        <ul className="mt-16 border-t border-ink md:mt-24">
          {posts.map((post) => (
            <li key={post.id} className="border-b border-line">
              <article className="grid gap-x-10 gap-y-3 py-8 md:grid-cols-[10rem_minmax(0,7fr)_8rem] md:py-10">
                <p className="label md:pt-3">{post.date ? <time dateTime={post.date}>{formatDate(post.date)}</time> : null}</p>
                <div>
                  <h2 className="display text-[clamp(1.5rem,3.4vw,3rem)] leading-[1.05]">
                    <Link href={`/blog/${post.slug}`} className="inline-block py-2 underline-offset-[6px] hover:underline">
                      {post.title}
                    </Link>
                  </h2>
                  {post.excerpt ? <p className="mt-3 max-w-[58ch] text-muted">{post.excerpt}</p> : null}
                </div>
                {post.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- the picture is served by the client's WordPress
                  <img
                    src={post.image.src}
                    alt={post.image.alt}
                    width={post.image.width}
                    height={post.image.height}
                    loading="lazy"
                    decoding="async"
                    className="mt-2 aspect-[4/5] h-auto w-32 object-cover md:mt-0 md:w-full"
                  />
                ) : null}
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-16 text-muted">No posts yet.</p>
      )}

      {totalPages > 1 ? (
        <nav aria-label="Journal pages" className="mt-16 flex items-center justify-between font-mono text-[14px]">
          {page > 1 ? (
            <Link href={page === 2 ? "/blog" : `/blog/page/${page - 1}`} className="act inline-block py-3">
              Newer posts
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">
            Page {page} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={`/blog/page/${page + 1}`} className="act inline-block py-3">
              Older posts
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </main>
  );
}
