import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { POSTS_PER_PAGE, WpPostList } from "@/components/WpPostList";
import { getPosts } from "@/lib/wordpress";

export const revalidate = 300;

// Built when first asked for, then kept for five minutes.
export function generateStaticParams() {
  return [];
}

const pageNumber = (n: string) => (/^[1-9][0-9]{0,3}$/.test(n) ? Number(n) : 0);

export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  const { n } = await params;
  return { title: `Journal, page ${pageNumber(n) || ""}`.trim() };
}

export default async function BlogPage({ params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  const page = pageNumber(n);
  if (!page) notFound();
  if (page === 1) redirect("/blog");
  const { posts, totalPages } = await getPosts({ page, perPage: POSTS_PER_PAGE });
  if (!posts.length) notFound();
  return <WpPostList posts={posts} page={page} totalPages={totalPages} />;
}
