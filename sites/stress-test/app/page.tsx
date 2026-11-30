import Link from "next/link";
import { ArrowRight, Layers, MousePointer2, Type, Volume2 } from "lucide-react";
import {
  Carousel,
  CharReveal,
  ClipReveal,
  CountUp,
  DrawPath,
  FaqList,
  HorizontalTrack,
  LineReveal,
  Magnetic,
  Marquee,
  MorphShape,
  Parallax,
  PinScrub,
  PricingTiers,
  ProcessSteps,
  QuoteBlock,
  ScrambleText,
  Sound,
  StackCards,
  Tilt,
  WorkGrid,
} from "@/motion";
import { ShaderHero } from "@/motion/ShaderHero";
import { PAGES } from "@/components/SiteNav";

/* An internal stress test. It has no client. Every number is a count from the studio, and every
   price, client name and quote is marked "Sample". */

const SCROLL = ["SmoothScroll", "PinScrub", "HorizontalTrack", "DrawPath", "Parallax", "ClipReveal", "MorphShape", "Marquee", "CountUp", "StackCards", "Carousel"];
const REST = ["LineReveal", "CharReveal", "ScrambleText", "Magnetic", "Tilt", "Cursor", "ImageTrail", "Sound", "ShaderFill", "ShaderHero", "ShardScene", "GlassScene", "BlobHero", "VideoHero", "VideoScrub"];

// Counts taken from the studio: studio/motion, ShaderFill's kinds, studio/fonts.json, studio/public/sounds/ui, this site's pages.
const COUNTS: Array<[number, string]> = [
  [31, "Blocks in the studio"],
  [15, "ShaderFill kinds"],
  [19, "Google fonts in the menu"],
  [50, "Interface sounds"],
  [PAGES.length, "Pages on this site"],
];

// Circle, square, triangle, four-point star, all in one 100 by 100 box.
const SHAPES = [
  "M50 8 A42 42 0 1 1 49.99 8 Z",
  "M12 12 H88 V88 H12 Z",
  "M50 8 L92 86 H8 Z",
  "M50 4 L61 39 L96 50 L61 61 L50 96 L39 61 L4 50 L39 39 Z",
];

const CELLS = Array.from({ length: 24 }, (_, i) => i);

const GROUPS = [
  { Icon: Layers, title: "Scroll", text: "Eleven blocks tied to the scroll position. This stack is one of them: each card sticks and the next slides over it." },
  { Icon: Type, title: "Type", text: "LineReveal, CharReveal and ScrambleText. The words stay real HTML, so they can be selected, searched and read aloud." },
  { Icon: MousePointer2, title: "Pointer", text: "Magnetic, Tilt, Cursor and ImageTrail. None of them runs on a touch screen." },
  { Icon: Volume2, title: "Sound", text: "One click and one hover sound from the Kenney pack, on the buttons only. Nothing plays by itself." },
];

// The pairings in studio/fonts.json. Only the fourth is loaded on this site.
const PAIRINGS: Array<[string, string, string]> = [
  ["Fraunces", "Inter, Geist Mono", "Warm editorial: food, craft, hospitality"],
  ["Instrument Serif", "Geist, JetBrains Mono", "Studio, portfolio, quiet luxury"],
  ["Bricolage Grotesque", "Newsreader", "Magazine, culture, opinion"],
  ["Unbounded", "Hanken Grotesk", "Loud launch, music, events"],
  ["Syne", "Source Serif 4, Geist Mono", "Art, fashion, gallery"],
  ["Big Shoulders", "Inter", "Sport, industry, posters"],
  ["Archivo", "Archivo, JetBrains Mono", "The template default"],
];

const TILTS: Array<[string, string, number]> = [
  ["Six degrees", "border border-line bg-panel", 6],
  ["Twelve degrees", "bg-accent text-ground", 12],
  ["Twenty degrees", "border border-line bg-panel", 20],
];

const H2 = "display max-w-[18ch] text-[clamp(1.8rem,4.4vw,3.6rem)] leading-[1.04]";

export default function Home() {
  return (
    <main id="top">
      {/* 1. Hero: ShaderHero, CharReveal, ScrambleText, Magnetic, Sound */}
      <section className="relative flex h-[100svh] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <ShaderHero colors={["#0b0b10", "#c6ff3d", "#f1efe9"]} speed={1.2} grain={0.08} />
        <div className="absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-ground to-transparent" />
        <div className="relative grid gap-1 font-mono text-[12px] uppercase tracking-[0.08em] text-muted">
          <ScrambleText as="p" text="Internal test site" trigger="load" />
          <ScrambleText as="p" text="31 blocks / 7 pages / never published" trigger="load" delay={0.2} />
        </div>
        <CharReveal
          as="h1"
          trigger="load"
          from="random"
          className="display relative mt-5 max-w-[11ch] text-[clamp(2.3rem,8.2vw,8rem)] leading-[0.95] uppercase"
        >
          Every block at once.
        </CharReveal>
        <div className="relative mt-8 flex flex-wrap items-center gap-4">
          <Magnetic className="inline-block p-3">
            <Sound click="/sounds/ui/click1.ogg" hover="/sounds/ui/rollover2.ogg">
              <a
                href="#signature"
                data-cursor="Go"
                className="inline-flex min-h-11 items-center gap-3 bg-accent px-7 py-4 font-mono text-[14px] text-ground"
              >
                Start scrolling
                <ArrowRight aria-hidden className="size-4 rotate-90" />
              </a>
            </Sound>
          </Magnetic>
          <p className="label">Move the mouse. Then turn on reduced motion and load it again.</p>
        </div>
      </section>

      {/* 2. Marquee, both ways */}
      <section aria-label="Blocks on this site" className="grid gap-5 border-y border-line py-6">
        <Marquee speed={80} gap="3rem">
          {SCROLL.map((b) => (
            <span key={b} className="display text-[clamp(1.3rem,2.8vw,2.2rem)] leading-none whitespace-nowrap">
              {b}
            </span>
          ))}
        </Marquee>
        <Marquee speed={50} direction="right" gap="3rem">
          {REST.map((b) => (
            <span key={b} className="font-mono text-[clamp(0.95rem,1.6vw,1.25rem)] whitespace-nowrap text-muted uppercase">
              {b}
            </span>
          ))}
        </Marquee>
      </section>

      {/* 3. LineReveal and ClipReveal */}
      <section className="grid items-end gap-10 px-5 py-28 md:grid-cols-2 md:px-10">
        <div>
          <p className="label">What this is</p>
          <LineReveal className="mt-6 max-w-[40ch] text-[clamp(1.15rem,1.7vw,1.5rem)] leading-[1.45]">
            A site made from the studio template with every block switched on. It is here to find what breaks when the
            blocks share one page: pins in the wrong order, canvases fighting for the graphics card, text that jumps
            when it splits.
          </LineReveal>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {(["left", "bottom", "top"] as const).map((from, i) => (
            <ClipReveal key={from} from={from} duration={1 + i * 0.3} className={`aspect-[3/5] ${i === 1 ? "mt-16" : ""}`}>
              <div
                className="flex h-full w-full items-end p-3"
                style={{ background: `linear-gradient(${150 + i * 40}deg, #c6ff3d, #14141c ${55 + i * 12}%)` }}
              >
                <span className="font-mono text-[12px] text-ink">from {from}</span>
              </div>
            </ClipReveal>
          ))}
        </div>
      </section>

      {/* 4. CountUp */}
      <section className="border-t border-line px-5 py-24 md:px-10">
        <h2 className="label">Counted from the studio</h2>
        <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-12 lg:grid-cols-5">
          {COUNTS.map(([n, label]) => (
            <div key={label} className="flex flex-col-reverse border-t border-line pt-5">
              <dt className="mt-3 text-[15px] text-muted">{label}</dt>
              <dd className="display text-[clamp(2.6rem,5.5vw,4.75rem)] leading-none">
                <CountUp value={n} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 5. The signature moment: PinScrub. One value, --p, drives everything in it. */}
      <PinScrub length={3} className="relative flex h-[100svh] flex-col justify-center gap-8 overflow-hidden px-5 pt-(--nav) md:px-10">
        <span id="signature" className="absolute top-0" />
        <div className="flex items-start justify-between gap-6">
          <div>
            <p className="label">Signature moment / PinScrub</p>
            <h2 className={`${H2} mt-4`}>One scroll value drives all of this.</h2>
          </div>
          <MorphShape shapes={SHAPES} mode="loop" duration={1.1} className="size-[clamp(4rem,12vw,9rem)] shrink-0 text-accent" />
        </div>
        <div aria-hidden className="grid grid-cols-8 gap-2 md:grid-cols-12">
          {CELLS.map((i) => (
            <div
              key={i}
              className="aspect-square bg-accent"
              style={{
                opacity: `clamp(0.08, calc(var(--p) * 24 - ${i}), 1)`,
                transform: `scale(clamp(0.4, calc(var(--p) * 24 - ${i} + 0.4), 1)) rotate(calc(var(--p) * ${90 + i * 15}deg))`,
              }}
            />
          ))}
        </div>
        <div className="h-[3px] bg-line">
          <div className="h-full origin-left bg-accent" style={{ transform: "scaleX(var(--p))" }} />
        </div>
        <div className="flex items-center gap-6">
          <div aria-hidden className="size-14 shrink-0 border-2 border-ink" style={{ transform: "rotate(calc(var(--p) * 2turn))" }}>
            <div className="h-1/2 w-[2px] translate-x-[calc(1.5rem-1px)] bg-accent" />
          </div>
          <p className="max-w-[46ch] text-[15px] leading-[1.5] text-muted">
            The cells, the bar, the dial and their timing all read one CSS variable. The shape in the corner runs on its
            own clock, to show a loop and a scrub side by side.
          </p>
        </div>
      </PinScrub>

      {/* 6. HorizontalTrack: one panel per page of the site, each in a Tilt */}
      <HorizontalTrack className="border-y border-line">
        {PAGES.slice(1).map((p, i) => (
          <article
            key={p.href}
            className="flex h-full w-[84vw] shrink-0 flex-col justify-between border-l border-line px-5 pt-[calc(var(--nav)+2rem)] pb-10 first:border-l-0 md:w-[42vw] md:px-10"
          >
            <p className="label">
              Page {i + 2} of {PAGES.length}
            </p>
            <Tilt max={8}>
              <Link href={p.href} data-cursor="Open" className="block border border-line bg-panel p-6 md:p-8">
                <h3 className="display text-[clamp(1.9rem,4.6vw,4rem)] leading-none">{p.name}</h3>
                <p className="mt-4 font-mono text-[13px] text-muted">{p.blocks}</p>
              </Link>
            </Tilt>
          </article>
        ))}
      </HorizontalTrack>

      {/* 7. DrawPath */}
      <section className="px-5 py-28 md:px-10">
        <h2 className={H2}>A line drawn by the scroll.</h2>
        <DrawPath
          className="mt-12"
          viewBox="0 0 1200 300"
          strokeWidth={3}
          d="M 8 250 C 160 250, 180 40, 330 40 S 470 260, 620 150 S 760 20, 880 140 S 1010 290, 1192 30"
        />
      </section>

      {/* 8. Parallax, five layers */}
      <section aria-label="Parallax layers" className="relative h-[130svh] overflow-hidden border-y border-line">
        <Parallax speed={-0.5} className="absolute inset-x-0 top-[16%]">
          <p aria-hidden className="display text-center text-[clamp(4rem,19vw,19rem)] leading-none text-line">
            DEPTH
          </p>
        </Parallax>
        <Parallax speed={0.4} className="absolute top-[26%] left-[8%]">
          <div className="h-[34svh] w-[24vw] bg-accent" />
        </Parallax>
        <Parallax speed={-1.2} className="absolute top-[50%] right-[10%]">
          <div className="h-[28svh] w-[20vw] bg-ink" />
        </Parallax>
        <Parallax speed={-2} className="absolute top-[68%] left-[38%]">
          <div className="size-[12vw] rounded-full border-2 border-accent" />
        </Parallax>
        <Parallax speed={0.9} className="absolute top-[12%] right-[30%]">
          <div className="h-[10svh] w-[10vw] bg-panel" />
        </Parallax>
        <Parallax speed={-0.15} className="absolute inset-x-5 bottom-10 md:inset-x-10">
          <h2 className={H2}>Five layers, five speeds.</h2>
        </Parallax>
      </section>

      {/* 9. MorphShape and CharReveal, both scrubbed */}
      <section className="grid items-center gap-10 px-5 py-[22svh] md:grid-cols-2 md:px-10">
        <MorphShape
          shapes={SHAPES}
          mode="scrub"
          fill="none"
          stroke="currentColor"
          strokeWidth={0.7}
          className="mx-auto size-[min(64vw,52svh)] text-accent"
        />
        <CharReveal trigger="scrub" from="center" className="display text-[clamp(2rem,5.4vw,5rem)] leading-[0.98] uppercase">
          Tied to the scroll
        </CharReveal>
      </section>

      {/* 10. StackCards */}
      <section className="px-5 pb-28 md:px-10">
        <h2 className={H2}>Four groups, one card each.</h2>
        <div className="mt-14">
          <StackCards top="calc(var(--nav) + 4vh)" offset={22} scale={0.05}>
            {GROUPS.map(({ Icon, title, text }, i) => (
              <article key={title} className="flex min-h-[56svh] flex-col justify-between border border-line bg-panel p-7 md:p-10">
                <div className="flex items-center justify-between">
                  <p className="label">
                    {i + 1} of {GROUPS.length}
                  </p>
                  <Icon aria-hidden className="size-7 text-accent" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="display text-[clamp(2.2rem,5.6vw,4.6rem)] leading-none">{title}</h3>
                  <p className="mt-5 max-w-[52ch] text-[17px] leading-[1.55] text-muted">{text}</p>
                </div>
              </article>
            ))}
          </StackCards>
        </div>
      </section>

      {/* 11. Carousel */}
      <section className="border-t border-line px-5 py-28 md:px-10">
        <h2 className={H2}>The pairings in the font menu.</h2>
        <Carousel label="Font pairings" slideClassName="w-[82%] sm:w-[46%] lg:w-[30%]" gap="1.25rem" className="mt-12">
          {PAIRINGS.map(([display, rest, fits], i) => (
            <article key={display} className="flex min-h-60 flex-col justify-between border border-line bg-panel p-6">
              <p className="label">
                Pairing {i + 1}
                {i === 3 ? " / on this site" : ""}
              </p>
              <div>
                <h3 className="display text-[clamp(1.3rem,2.1vw,1.9rem)] leading-[1.08]">{display}</h3>
                <p className="mt-2 font-mono text-[13px] text-muted">with {rest}</p>
                <p className="mt-5 text-[15px] leading-[1.5]">{fits}</p>
              </div>
            </article>
          ))}
        </Carousel>
      </section>

      {/* 12. Tilt at three strengths */}
      <section className="border-t border-line px-5 py-28 md:px-10">
        <h2 className={H2}>Tilt, at three strengths.</h2>
        <div className="mt-12 grid gap-8 md:grid-cols-3">
          {TILTS.map(([name, cls, max]) => (
            <Tilt key={name} max={max}>
              <article className={`flex aspect-[4/5] flex-col justify-between p-6 ${cls}`}>
                <p className="font-mono text-[12px] tracking-[0.08em] uppercase">max {max}</p>
                <h3 className="display text-[clamp(1.6rem,2.8vw,2.4rem)] leading-none">{name}</h3>
              </article>
            </Tilt>
          ))}
        </div>
      </section>

      {/* 13 to 17. The five section blocks */}
      <WorkGrid
        label="Work"
        heading="The other six pages"
        items={PAGES.slice(1).map((p) => ({ title: p.name, client: "Stress test", summary: p.blocks, href: p.href }))}
      />

      <ProcessSteps
        label="Process"
        heading="How the studio makes a site"
        steps={[
          { title: "Brief", text: "The New client form writes brief.md. No code is written before the sentence and the signature moment are filled in." },
          { title: "Look", text: "Colours and type are set in globals.css and layout.tsx, from the brief or from a pairing in the font menu." },
          { title: "Blocks", text: "The page is built from blocks copied into the site's own motion folder, so the folder can be handed over alone." },
          { title: "QA gate", text: "Four passes: desktop and iPhone 13, with motion on and with reduced motion on." },
          { title: "Publish", text: "Only on request, and only with a passing QA report, no open placeholder and an approval." },
        ]}
      />

      <PricingTiers
        label="Pricing"
        heading="Sample tiers"
        tiers={[
          { name: "Sample tier one", price: "$000", note: "Sample note", includes: ["Sample item one", "Sample item two"], cta: { label: "Sample action", href: "/contact" } },
          {
            name: "Sample tier two",
            price: "$000",
            note: "Sample note",
            includes: ["Sample item one", "Sample item two", "Sample item three"],
            cta: { label: "Sample action", href: "/contact" },
            featured: true,
          },
          { name: "Sample tier three", price: "$000", includes: ["Sample item one", "Sample item two"] },
        ]}
      />

      <FaqList
        label="FAQ"
        heading="About this test"
        items={[
          { q: "Is this a client site?", a: "No. It is the studio's own test and it is never published. site.config.json keeps it hidden from search engines." },
          { q: "Why does each 3D block have its own page?", a: "The block rules allow one real 3D object per page, so three.js only loads on the pages that use it and no page runs two canvases of that weight." },
          { q: "Which ShaderFill kinds are missing?", a: "Fluted, halftone and thermal. They filter a picture, and this site has no picture to give them." },
          { q: "What happens under reduced motion?", a: "Every block shows its final state and animates nothing. Pinned sections are released and the horizontal row scrolls by hand." },
          { q: "Does the contact form send mail?", a: "Not here. No mail key is set, so a correct message is checked and then refused with a plain notice." },
        ]}
      />

      <QuoteBlock
        label="Testimonial"
        quote="Sample quote. It is long enough to wrap over a few lines, so you can watch it rise line by line as it enters the screen."
        name="Sample person"
        role="Sample role, Sample company"
      />

      {/* 18. Close: Magnetic and Sound again */}
      <section className="flex min-h-[70svh] flex-col items-center justify-center gap-6 border-t border-line px-5 text-center">
        <p className="label">Six more pages</p>
        <LineReveal as="h2" className="display max-w-[16ch] text-[clamp(2rem,5.4vw,4.8rem)] leading-[1.02]">
          Now the heavy ones.
        </LineReveal>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Magnetic className="inline-block p-5">
            <Sound click="/sounds/ui/click3.ogg" hover="/sounds/ui/rollover2.ogg">
              <Link
                href="/shaders"
                data-cursor="Next"
                className="inline-flex min-h-11 items-center gap-3 bg-accent px-8 py-5 font-mono text-[14px] text-ground"
              >
                Shaders
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </Sound>
          </Magnetic>
          <Magnetic className="inline-block p-5" strength={0.6}>
            <Sound click="/sounds/ui/switch1.ogg">
              <a href="#top" className="inline-flex min-h-11 items-center border border-line px-8 py-5 font-mono text-[14px]">
                Back to the top
              </a>
            </Sound>
          </Magnetic>
        </div>
      </section>
    </main>
  );
}
