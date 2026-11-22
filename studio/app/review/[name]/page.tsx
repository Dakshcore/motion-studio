import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { review, type ReviewState } from "../review";
import { ReviewBoard } from "./ReviewBoard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Review" };

// The review desk of one site. Local studio only.
export default async function ReviewPage({ params }: { params: Promise<{ name: string }> }) {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) notFound();
  const { name } = await params;
  const state = review<ReviewState>("state", name);
  if (!state.ok) notFound();

  return (
    <main className="px-5 pb-24 md:px-10">
      <header className="pt-5 pb-10">
        <div className="flex items-baseline justify-between">
          <Link href="/" className="label underline-offset-4 hover:underline">
            Motion studio
          </Link>
          <p className="label">Private / localhost only</p>
        </div>
        <p className="label mt-14">Review</p>
        <h1 className="wide mt-2 text-[clamp(2.2rem,6vw,5.5rem)] leading-[0.95] uppercase">{state.name}</h1>
      </header>
      <ReviewBoard state={state} />
    </main>
  );
}
