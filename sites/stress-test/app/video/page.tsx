import type { Metadata } from "next";
import { LineReveal, VideoHero, VideoScrub } from "@/motion";
import { NextPage } from "@/components/NextPage";

export const metadata: Metadata = { title: "Video" };

/* VideoHero and VideoScrub. Both clips are the studio's ffmpeg placeholders. */

export default function Video() {
  return (
    <main>
      <section className="relative flex h-[100svh] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <VideoHero src="/video/placeholder-loop.mp4" poster="/video/placeholder-poster.jpg" />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground to-transparent" />
        <p className="label relative">VideoHero / a placeholder clip, looping</p>
        <LineReveal
          as="h1"
          trigger="load"
          className="display relative mt-4 max-w-[11ch] text-[clamp(2.3rem,8vw,7.5rem)] leading-[0.95] uppercase"
        >
          Film behind the words.
        </LineReveal>
      </section>

      <VideoScrub src="/video/placeholder-scrub.mp4" poster="/video/placeholder-poster.jpg" length={4}>
        <div className="flex h-full flex-col justify-between px-5 pt-[calc(var(--nav)+1.5rem)] pb-10 md:px-10">
          <p className="label">VideoScrub / scroll down to play, scroll up to rewind</p>
          <div>
            <div className="flex items-end justify-between gap-6">
              <h2 className="display text-[clamp(1.8rem,6vw,5.5rem)] leading-none" style={{ opacity: "calc(1 - var(--p) * 2.5)" }}>
                First frame
              </h2>
              <h2
                className="display text-right text-[clamp(1.8rem,6vw,5.5rem)] leading-none text-accent"
                style={{ opacity: "calc(var(--p) * 2.5 - 1.5)" }}
              >
                Last frame
              </h2>
            </div>
            <div className="mt-6 h-[3px] bg-line">
              <div className="h-full origin-left bg-accent" style={{ transform: "scaleX(var(--p))" }} />
            </div>
          </div>
        </div>
      </VideoScrub>

      <NextPage after="/video" />
    </main>
  );
}
