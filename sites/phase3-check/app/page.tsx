import { ClipReveal, DrawPath, LineReveal, Magnetic, PinScrub, ScrambleText, ShaderFill } from "@/motion";

export default function Home() {
  return (
    <main>
      <section className="relative flex h-[100svh] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <ShaderFill kind="grain" colors={["#0f0f0d", "#ff5b24", "#eceae2"]} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/85 to-transparent" />
        <ScrambleText text="Made to order" trigger="load" className="label relative mb-4 block" />
        <LineReveal
          as="h1"
          trigger="load"
          className="display relative max-w-[16ch] text-[clamp(2.4rem,8vw,6.4rem)] leading-[1.02]"
        >
          Notebooks bound by hand, one at a time.
        </LineReveal>
      </section>

      <section className="grid gap-10 px-5 py-32 md:grid-cols-2 md:px-10">
        <LineReveal className="max-w-[44ch] text-[22px] leading-[1.45]">
          Phase 3 Check is a two-person bindery. Every notebook is cut, folded and sewn to
          order — slow, deliberate work, made for someone who will actually carry it.
        </LineReveal>
        <ClipReveal from="bottom" className="aspect-[4/5]">
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-line/40 p-10 text-center">
            <p className="label">Materials</p>
            <p className="display text-[clamp(1.4rem,3vw,2rem)]">Paper. Thread. Time.</p>
          </div>
        </ClipReveal>
      </section>

      <section className="px-5 py-32 md:px-10">
        <p className="label mb-10">Every notebook starts with a single thread</p>
        <DrawPath
          d="M0,100 C150,20 300,180 450,100 C600,20 750,180 900,100 C1000,60 1100,140 1200,100"
          viewBox="0 0 1200 200"
          className="text-accent"
        />
      </section>

      <PinScrub length={2} className="flex h-[100svh] flex-col justify-center gap-8 px-5 md:px-10">
        <p className="label">How a notebook gets made</p>
        <ol className="display space-y-2 text-[clamp(1.5rem,4.5vw,3rem)] leading-tight">
          <li>Cut by hand.</li>
          <li>Folded and sewn.</li>
          <li>Cased and pressed.</li>
          <li>Wrapped for sending.</li>
        </ol>
        <div className="h-[2px] bg-line">
          <div className="h-full origin-left bg-accent" style={{ transform: "scaleX(var(--p))" }} />
        </div>
      </PinScrub>

      <section id="contact" className="flex min-h-[70svh] flex-col items-center justify-center gap-8 px-5 py-32 text-center md:px-10">
        <LineReveal as="h2" className="display max-w-[22ch] text-[clamp(1.8rem,5vw,3.2rem)] leading-tight">
          Choosing one as a gift? Start here.
        </LineReveal>
        <Magnetic className="inline-block p-10">
          <a href="mailto:studio@phase3-check.test" className="inline-block bg-accent px-8 py-5 font-mono text-[14px] text-ground">
            Start an order
          </a>
        </Magnetic>
        <p className="label max-w-[36ch] normal-case">
          Write to studio@phase3-check.test to start an order.
        </p>
      </section>
    </main>
  );
}
