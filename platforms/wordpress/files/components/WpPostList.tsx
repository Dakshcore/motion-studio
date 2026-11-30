import Link from "next/link";
import { connected, formatDate, type WpPost } from "@/lib/wordpress";

export const POSTS_PER_PAGE = 12;

/* The list of posts on /blog and /blog/page/<n>. Restyle it to the site; keep the links. */
export function WpPostList({ posts, page, totalPages }: { posts: WpPost[]; page: number; totalPages: number }) {
  return (
    <main className="mx-auto max-w-[72rem] px-5 pt-32 pb-24 md:px-10">
      <h1 className="display text-[clamp(2.4rem,7vw,6rem)] leading-[0.96] uppercase">Blog</h1>
      {connected ? null : (
        <p className="label mt-6" role="note">
          Sample posts. This site is not connected to WordPress yet.
        </p>
      )}

      {posts.length ? (
        <ul className="mt-16 grid gap-x-10 gap-y-16 md:grid-cols-2">
          {posts.map((post) => (
            <li key={post.id} className="border-t border-line pt-6">
              <article>
                {post.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- the picture is served by the client's WordPress
                  <img
                    src={post.image.src}
                    alt={post.image.alt}
                    width={post.image.width}
                    height={post.image.height}
                    loading="lazy"
                    decoding="async"
                    className="mb-6 aspect-[3/2] h-auto w-full object-cover"
                  />
                ) : null}
                {post.date ? (
                  <time dateTime={post.date} className="label">
                    {formatDate(post.date)}
                  </time>
                ) : null}
                <h2 className="mt-3 text-[clamp(1.5rem,2.6vw,2.1rem)] leading-[1.12] font-semibold">
                  <Link href={`/blog/${post.slug}`} className="underline-offset-4 hover:underline">
                    {post.title}
                  </Link>
                </h2>
                {post.excerpt ? <p className="mt-4 max-w-[58ch] text-[17px] leading-[1.55] text-muted">{post.excerpt}</p> : null}
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-16 text-[18px] text-muted">No posts yet.</p>
      )}

      {totalPages > 1 ? (
        <nav aria-label="Blog pages" className="mt-20 flex items-center justify-between border-t border-line pt-6 font-mono text-[14px]">
          {page > 1 ? (
            <Link href={page === 2 ? "/blog" : `/blog/page/${page - 1}`} className="inline-block py-3 underline-offset-4 hover:underline">
              Newer posts
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">
            Page {page} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={`/blog/page/${page + 1}`} className="inline-block py-3 underline-offset-4 hover:underline">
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
