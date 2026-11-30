import type { Metadata } from "next";
import { CharReveal, ImageTrail, LineReveal } from "@/motion";
import { BlobHero } from "@/motion/BlobHero";
import { NextPage } from "@/components/NextPage";

export const metadata: Metadata = { title: "Blob" };

/* BlobHero as the first screen, then ImageTrail. The blob is the only 3D canvas on this page. */

const TRAIL = [1, 2, 3, 4, 5].map((n) => `/trail/${n}.svg`);

export default function Blob() {
  return (
    <main>
      <section className="relative flex h-[100svh] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <BlobHero color="#f1efe9" accent="#c6ff3d" amount={0.4} speed={1.2} />
        <p className="label relative">BlobHero / scrolling away stirs it</p>
        <CharReveal
          as="h1"
          trigger="load"
          from="end"
          className="display relative mt-4 max-w-[11ch] text-[clamp(2.3rem,8vw,7.5rem)] leading-[0.95] uppercase"
        >
          A body that breathes.
        </CharReveal>
      </section>

      <ImageTrail
        images={TRAIL}
        size={170}
        every={70}
        life={1.1}
        className="flex min-h-[100svh] flex-col justify-center border-t border-line px-5 md:px-10"
      >
        <p className="label relative">ImageTrail / move the mouse across this screen</p>
        <LineReveal as="h2" className="display relative mt-4 max-w-[14ch] text-[clamp(2rem,6vw,5.5rem)] leading-[0.98]">
          Five shapes follow the pointer.
        </LineReveal>
        <p className="relative mt-6 max-w-[44ch] text-[17px] leading-[1.55] text-muted">
          The pictures are plain shapes drawn for the test. On a touch screen this block does nothing and the text is
          all there is.
        </p>
      </ImageTrail>

      <NextPage after="/blob" />
    </main>
  );
}
