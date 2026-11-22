import type { Metadata } from "next";
import Link from "next/link";
import { IntakeForm } from "./IntakeForm";

export const metadata: Metadata = { title: "New client" };

export default function NewClient() {
  return (
    <main className="px-5 pb-24 md:px-10">
      <header className="pt-5 pb-12">
        <div className="flex items-baseline justify-between">
          <Link href="/" className="label underline-offset-4 hover:underline">
            Motion studio
          </Link>
          <p className="label">Private / localhost only</p>
        </div>
        <h1 className="wide mt-16 text-[clamp(2.6rem,9vw,9rem)] leading-[0.9] uppercase">New client</h1>
        <p className="mt-6 max-w-[56ch] text-[18px] leading-[1.5] text-muted">
          Fill in what you know. This makes the site folder and writes the brief. The build starts from that brief.
          Only the three marked answers are needed.
        </p>
      </header>
      <IntakeForm />
    </main>
  );
}
