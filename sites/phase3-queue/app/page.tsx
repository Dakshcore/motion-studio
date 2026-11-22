import { ClipReveal, LineReveal, Magnetic, PinScrub } from "@/motion";
import { ShaderHero } from "@/motion/ShaderHero";

/* Starter page. Replace every word and colour from brief.md. */
export default function Home() {
  return (
    <main>
      <section className="relative flex h-[100svh] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <ShaderHero colors={["#0f0f0d", "#ff5b24", "#eceae2"]} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/85 to-transparent" />
        <LineReveal
          as="h1"
          trigger="load"
          className="display relative max-w-[12ch] text-[clamp(2.6rem,9vw,9rem)] leading-[0.94] uppercase"
        >
          Headline from the brief.
        </LineReveal>
      </section>

      <section className="grid gap-10 px-5 py-32 md:grid-cols-2 md:px-10">
        <LineReveal className="max-w-[44ch] text-[22px] leading-[1.45]">
          One short paragraph that says what the client does and who it is for.
        </LineReveal>
        <ClipReveal from="bottom" className="aspect-[4/5]">
          <div className="h-full w-full bg-accent" />
        </ClipReveal>
      </section>

      <PinScrub length={2} className="flex h-[100svh] flex-col justify-center gap-8 px-5 md:px-10">
        <p className="label">The signature moment goes here</p>
        <div className="h-[2px] bg-line">
          <div className="h-full origin-left bg-accent" style={{ transform: "scaleX(var(--p))" }} />
        </div>
      </PinScrub>
      <p className="sr-only">Added after the block by the stub.</p>

      <section className="flex h-[80svh] items-center justify-center">
        <Magnetic className="inline-block p-10">
          <a href="mailto:" className="inline-block bg-accent px-8 py-5 font-mono text-[14px] text-ground">
            Call to action, changed by the stub
          </a>
        </Magnetic>
      </section>
    </main>
  );
}
