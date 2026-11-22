import { ClipReveal, LineReveal, Magnetic, PinScrub } from "@/motion";
import { ShaderFill } from "@/motion/ShaderFill";

/*
  PinScrub only exposes the scroll position as the CSS variable --p (0 to 1). The three
  beats below read --p directly: each is a flat-top window with a short ramp on either
  side, built from min()/clamp() so no beat needs JavaScript to show or hide. The last
  beat's window ends exactly at --p: 1, so reduced motion (which holds --p at 1) still
  lands on the finished line, not a faded one.
*/
const beats = [
  "Type is set by hand, letter by letter.",
  "Ink is mixed, then pressed into cotton paper under real weight.",
  "Each sheet carries the impression. No two exactly alike.",
];

function beatStyle(index: number, total: number) {
  const span = 1 / total;
  const lo = index * span;
  const hi = lo + span * 0.72;
  const m = span * 0.28;
  return {
    opacity: `clamp(0, min(1, calc((var(--p) - ${lo - m}) / ${m}), calc((${hi + m} - var(--p)) / ${m})), 1)`,
  } as const;
}

export default function Home() {
  return (
    <main>
      <section className="relative flex h-[100svh] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <ShaderFill kind="grain" colors={["#0f0f0d", "#ff5b24", "#eceae2"]} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/85 to-transparent" />
        <LineReveal
          as="h1"
          trigger="load"
          className="display relative max-w-[14ch] text-[clamp(2.6rem,9vw,7.5rem)] leading-[0.98]"
        >
          Printed by hand, pressed to last.
        </LineReveal>
        <LineReveal
          trigger="load"
          delay={0.25}
          className="label relative mt-6 max-w-[30ch] text-[13px] normal-case tracking-normal text-ink/80"
        >
          Hand-printed wedding invitations and small-run posters.
        </LineReveal>
      </section>

      <section className="grid gap-10 px-5 py-32 md:grid-cols-2 md:px-10">
        <LineReveal className="max-w-[46ch] text-[22px] leading-[1.5]">
          Phase Two Check is a two-person letterpress studio making wedding invitations and
          small-run posters. Every piece is set, inked and pressed by hand, then checked by eye
          before it goes out.
        </LineReveal>
        <ClipReveal from="bottom" className="flex aspect-[4/5] items-center justify-center bg-line/40 p-10">
          <p className="display text-center text-[clamp(1.6rem,3vw,2.4rem)] leading-tight text-ink">
            Hand-set.
            <br />
            Pressed by hand.
          </p>
        </ClipReveal>
      </section>

      <PinScrub length={3} className="relative flex h-[100svh] flex-col justify-center gap-8 px-5 md:px-10">
        <p className="label">How a piece is made</p>
        <div className="relative h-[clamp(8rem,18vw,11rem)]">
          {beats.map((beat, i) => (
            <p
              key={beat}
              style={beatStyle(i, beats.length)}
              className="display absolute inset-x-0 top-0 max-w-[24ch] text-[clamp(2rem,6vw,4rem)] leading-[1.05]"
            >
              {beat}
            </p>
          ))}
        </div>
        <div className="h-[2px] bg-line">
          <div className="h-full origin-left bg-accent" style={{ transform: "scaleX(var(--p))" }} />
        </div>
      </PinScrub>

      <section className="flex h-[70svh] flex-col items-center justify-center gap-10 px-5 text-center md:px-10">
        <LineReveal as="h2" className="display max-w-[22ch] text-[clamp(2rem,5vw,3.4rem)] leading-tight">
          Planning a wedding? Start with a sample pack.
        </LineReveal>
        <Magnetic className="inline-block p-10">
          <a
            href="mailto:press@phase2-check.test"
            className="inline-block bg-accent px-8 py-5 font-mono text-[14px] text-ground"
          >
            Ask for a sample pack
          </a>
        </Magnetic>
        <p className="label">press@phase2-check.test</p>
      </section>
    </main>
  );
}
