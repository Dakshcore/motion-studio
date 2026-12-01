import type { Metadata } from "next";
import { POSTS_PER_PAGE, WpPostList } from "@/components/WpPostList";
import { getPosts } from "@/lib/wordpress";

// Ask WordPress again at most every five minutes. Keep equal to REVALIDATE_SECONDS in lib/wordpress.ts.
export const revalidate = 300;

export const metadata: Metadata = { title: "Journal" };

export default async function Blog() {
  const { posts, totalPages } = await getPosts({ page: 1, perPage: POSTS_PER_PAGE });
  return <WpPostList posts={posts} page={1} totalPages={totalPages} />;
}
