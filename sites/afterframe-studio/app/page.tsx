import { ClipReveal, HorizontalTrack, LineReveal, Magnetic, ShaderFill } from "@/motion";
import { ShardScene } from "@/motion/ShardScene";

const services = [
  {
    index: "01 / Scroll",
    title: "Stories that scroll",
    text: "Sections that pin, scrub and reveal in the order the page is read.",
  },
  {
    index: "02 / Type",
    title: "Type that performs",
    text: "Headlines that split, draw and settle instead of just appearing.",
  },
  {
    index: "03 / Pointer",
    title: "Pointer-aware interfaces",
    text: "Buttons, cards and scenes that lean toward the cursor.",
  },
  {
    index: "04 / 3D",
    title: "A 3D centrepiece",
    text: "One real object, built once, carried through the whole site.",
  },
];

export default function Home() {
  return (
    <main>
      <section className="relative flex h-[100svh] flex-col justify-between overflow-hidden px-5 pt-8 pb-10 md:px-10">
        <ShaderFill kind="grain" colors={["#0b0a09", "#ffab2e", "#ece7dd"]} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/90 to-transparent" />

        <div className="relative flex items-center justify-between">
          <span className="label">Afterframe</span>
          <span className="label">Motion-built websites</span>
        </div>

        <LineReveal
          as="h1"
          trigger="load"
          className="display relative max-w-[14ch] text-[clamp(2.6rem,9vw,8rem)] leading-[0.94] uppercase"
        >
          Sites built the way they move.
        </LineReveal>
      </section>

      <section className="grid gap-10 px-5 py-32 md:grid-cols-2 md:px-10">
        <div className="flex flex-col gap-6">
          <span className="label">Who this is for</span>
          <LineReveal className="max-w-[44ch] text-[22px] leading-[1.45]">
            Afterframe is a one-person studio that builds custom sites with scroll, type,
            pointer and 3D motion — built and handed over. For founders and brand owners who
            want a site that stands out.
          </LineReveal>
        </div>
        <ClipReveal from="bottom" className="aspect-[4/5]">
          <div className="flex h-full w-full flex-col items-start justify-between gap-2 bg-accent p-8 text-ground">
            <span className="label text-ground/70">What this site is not</span>
            <p className="display text-[clamp(1.6rem,3.2vw,2.6rem)] leading-tight uppercase">
              No stock photos. No fake logos. No invented numbers.
            </p>
          </div>
        </ClipReveal>
      </section>

      <ShardScene length={2} color="#ece7dd" accent="#ffab2e">
        <div className="relative flex h-full items-center justify-center px-5 text-center motion-reduce:flex-col motion-reduce:gap-6">
          <h2
            className="display absolute max-w-[18ch] text-[clamp(2.2rem,7vw,6rem)] leading-[0.95] uppercase motion-reduce:static motion-reduce:opacity-100!"
            style={{ opacity: "calc(1 - var(--p) * 2)" }}
          >
            Most sites sit still.
          </h2>
          <h2
            className="display absolute max-w-[18ch] text-[clamp(2.2rem,7vw,6rem)] leading-[0.95] text-accent uppercase motion-reduce:static motion-reduce:opacity-100!"
            style={{ opacity: "calc(var(--p) * 2 - 1)" }}
          >
            Yours will move.
          </h2>
        </div>
      </ShardScene>

      <section className="flex flex-col gap-10 px-5 pt-32 pb-10 md:px-10">
        <span className="label">What the studio builds</span>
      </section>

      <HorizontalTrack trackClassName="items-center gap-6 px-5 md:px-10">
        {services.map((s) => (
          <article
            key={s.index}
            className="flex w-[80vw] shrink-0 flex-col justify-between gap-6 border border-line p-8 md:w-[32vw]"
          >
            <span className="label">{s.index}</span>
            <div className="flex flex-col gap-3">
              <h3 className="display text-[clamp(1.6rem,3vw,2.4rem)] leading-[1] uppercase">{s.title}</h3>
              <p className="max-w-[32ch] text-ink/80">{s.text}</p>
            </div>
          </article>
        ))}
      </HorizontalTrack>

      <section className="flex h-[90svh] flex-col items-center justify-center gap-8 px-5 text-center md:px-10">
        <LineReveal as="h2" className="display max-w-[20ch] text-[clamp(2rem,6vw,4.5rem)] leading-[0.95] uppercase">
          Want a site that moves?
        </LineReveal>
        <Magnetic className="inline-block p-10">
          <a
            href="mailto:"
            className="inline-block bg-accent px-8 py-5 font-mono text-[14px] text-ground"
          >
            Start a project — [CLIENT: contact address for the site]
          </a>
        </Magnetic>
      </section>

      <footer className="flex items-center justify-between border-t border-line px-5 py-8 md:px-10">
        <span className="label">Afterframe</span>
        <span className="label">Motion-built websites</span>
      </footer>
    </main>
  );
}
