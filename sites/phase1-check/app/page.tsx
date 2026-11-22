import { ClipReveal, LineReveal, Magnetic, Parallax, PinScrub } from "@/motion";
import { ShaderFill } from "@/motion/ShaderFill";

export default function Home() {
  return (
    <main>
      <section className="relative flex h-[100svh] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <ShaderFill kind="rays" colors={["#0f0f0d", "#ff5b24", "#eceae2"]} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/85 to-transparent" />
        <p className="label relative mb-4">[CLIENT: client name]</p>
        {/* Signature moment: the headline wipes in. */}
        <ClipReveal from="bottom" className="relative max-w-[14ch]">
          <h1 className="display text-[clamp(2.6rem,9vw,8rem)] leading-[0.94] uppercase">
            A test fixture for the Phase 1 checks.
          </h1>
        </ClipReveal>
      </section>

      <section className="relative grid gap-10 overflow-hidden px-5 py-32 md:grid-cols-2 md:px-10">
        <Parallax speed={-0.3} className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2 select-none">
          <span className="display text-[16vw] leading-none text-line/40 md:text-[11vw]">[CLIENT: client name]</span>
        </Parallax>
        <LineReveal className="relative max-w-[44ch] text-[22px] leading-[1.45]">
          [CLIENT: who the client is] &mdash; [CLIENT: what the client sells or does].
        </LineReveal>
      </section>

      <PinScrub length={2} className="flex h-[100svh] flex-col justify-center gap-8 px-5 md:px-10">
        <p className="label">[CLIENT: who visits the site and what they should do next]</p>
        <div className="h-[2px] bg-line">
          <div className="h-full origin-left bg-accent" style={{ transform: "scaleX(var(--p))" }} />
        </div>
      </PinScrub>

      <section className="flex h-[80svh] items-center justify-center">
        <Magnetic className="inline-block p-10">
          <span className="inline-block bg-accent px-8 py-5 font-mono text-[14px] text-ground">
            [CLIENT: contact address for the site]
          </span>
        </Magnetic>
      </section>
    </main>
  );
}
