import type { Metadata } from "next";
import { LineReveal } from "@/motion";
import { ShardScene } from "@/motion/ShardScene";
import { NextPage } from "@/components/NextPage";

export const metadata: Metadata = { title: "Shards" };

/* ShardScene: a sculpture that comes apart as the page scrolls. The only 3D canvas on this page. */

export default function Shards() {
  return (
    <main>
      <ShardScene length={3} color="#f1efe9" accent="#c6ff3d" lines={["Whole", "Apart"]} linesClassName="uppercase">
        <h1 className="label absolute top-[calc(var(--nav)+1.5rem)] left-5 md:left-10">
          ShardScene / scroll to break it
        </h1>
      </ShardScene>

      <section className="px-5 py-28 md:px-10">
        <LineReveal className="max-w-[44ch] text-[clamp(1.15rem,1.7vw,1.5rem)] leading-[1.45]">
          The first word gives way to the second as the shards come apart. Under reduced motion the object holds one
          frame and both words show, stacked.
        </LineReveal>
      </section>

      <NextPage after="/shards" />
    </main>
  );
}
