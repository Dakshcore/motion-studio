import { ArrowRight, Layers, MousePointer2, Type, Volume2 } from "lucide-react";
import {
  Carousel,
  CountUp,
  Cursor,
  ImageTrail,
  LineReveal,
  Magnetic,
  Marquee,
  Sound,
  StackCards,
} from "@/motion";
import { ContactForm } from "./contact/ContactForm";

/* An internal test page. It shows the studio's free fonts, icons, blocks and sounds. It has no client. */

const TRAIL = [1, 2, 3, 4, 5].map((n) => `/trail/${n}.svg`);

const PARTS = ["Marquee", "CountUp", "StackCards", "Carousel", "Cursor", "ImageTrail", "Sound", "Lucide icons"];

// Counts taken from the studio: studio/fonts.json, studio/motion and studio/public/sounds/ui.
const COUNTS: Array<[number, string]> = [
  [19, "Google fonts in the menu"],
  [7, "Font pairings"],
  [7, "New blocks"],
  [50, "Interface sounds"],
];

const CARDS = [
  {
    Icon: Type,
    title: "Type",
    text: "This page uses one pairing from the font menu: Fraunces for headings, Inter for text and Geist Mono for labels.",
  },
  {
    Icon: Layers,
    title: "Scroll",
    text: "These cards are StackCards. Each one sticks, and the next slides over it. The row of words above is Marquee and the numbers are CountUp.",
  },
  {
    Icon: MousePointer2,
    title: "Pointer",
    text: "The ring that follows the mouse is Cursor. The shapes in the first screen are ImageTrail. Neither runs on a touch screen.",
  },
  {
    Icon: Volume2,
    title: "Sound",
    text: "The button at the end of the page plays a click and a hover sound from the Kenney pack. Nothing plays by itself.",
  },
];

// The pairings in studio/fonts.json. Only the first is loaded on this page.
const PAIRINGS: Array<[string, string, string]> = [
  ["Fraunces", "Inter, Geist Mono", "Warm editorial: food, craft, hospitality"],
  ["Instrument Serif", "Geist, JetBrains Mono", "Studio, portfolio, quiet luxury"],
  ["Bricolage Grotesque", "Newsreader", "Magazine, culture, opinion"],
  ["Unbounded", "Hanken Grotesk", "Loud launch, music, events"],
  ["Syne", "Source Serif 4, Geist Mono", "Art, fashion, gallery"],
  ["Big Shoulders", "Inter", "Sport, industry, posters"],
  ["Archivo", "Archivo, JetBrains Mono", "The template default"],
];

export default function Home() {
  return (
    <main id="top">
      <Cursor variant="ring" color="var(--accent)" />

      <ImageTrail images={TRAIL} size={160} className="flex min-h-[100svh] flex-col justify-end px-5 pb-12 md:px-10">
        <p className="label relative">Internal test page. Move the mouse.</p>
        <LineReveal
          as="h1"
          trigger="load"
          className="display relative mt-4 max-w-[14ch] text-[clamp(2.8rem,9vw,8.5rem)] leading-[0.95]"
        >
          A test page for the free kit.
        </LineReveal>
      </ImageTrail>

      <section aria-label="What is on this page" className="border-y border-line py-6">
        <Marquee speed={70} gap="3.5rem">
          {PARTS.map((p) => (
            <span key={p} className="display text-[clamp(1.6rem,3.5vw,2.75rem)] leading-none whitespace-nowrap">
              {p}
            </span>
          ))}
        </Marquee>
      </section>

      <section className="px-5 py-28 md:px-10">
        <h2 className="label">What was added</h2>
        <dl className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {COUNTS.map(([n, label]) => (
            <div key={label} className="flex flex-col-reverse border-t border-line pt-5">
              <dt className="mt-3 text-[15px] text-muted">{label}</dt>
              <dd className="display text-[clamp(3.5rem,7vw,6rem)] leading-none">
                <CountUp value={n} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="px-5 pb-28 md:px-10">
        <h2 className="display max-w-[18ch] text-[clamp(2rem,5vw,4rem)] leading-[1.02]">Four groups, one card each.</h2>
        <div className="mt-14">
          <StackCards top="10vh" offset={20}>
            {CARDS.map(({ Icon, title, text }, i) => (
              <article
                key={title}
                className="flex min-h-[58svh] flex-col justify-between border border-line bg-ground p-7 md:p-10"
              >
                <div className="flex items-center justify-between">
                  <p className="label">
                    {i + 1} of {CARDS.length}
                  </p>
                  <Icon aria-hidden className="size-7 text-accent" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="display text-[clamp(2.4rem,6vw,5rem)] leading-none">{title}</h3>
                  <p className="mt-5 max-w-[52ch] text-[17px] leading-[1.55] text-muted">{text}</p>
                </div>
              </article>
            ))}
          </StackCards>
        </div>
      </section>

      <section className="px-5 py-28 md:px-10">
        <h2 className="display max-w-[18ch] text-[clamp(2rem,5vw,4rem)] leading-[1.02]">The pairings in the font menu.</h2>
        <Carousel label="Font pairings" slideClassName="w-[82%] sm:w-[46%] lg:w-[30%]" gap="1.25rem" className="mt-12">
          {PAIRINGS.map(([display, rest, fits], i) => (
            <article key={display} className="flex min-h-64 flex-col justify-between border border-line p-6">
              <p className="label">Pairing {i + 1}</p>
              <div>
                <h3 className="display text-[clamp(1.6rem,2.6vw,2.4rem)] leading-[1.05]">{display}</h3>
                <p className="mt-2 font-mono text-[13px] text-muted">with {rest}</p>
                <p className="mt-5 text-[15px] leading-[1.5]">{fits}</p>
              </div>
            </article>
          ))}
        </Carousel>
      </section>

      <section className="grid gap-12 border-t border-line px-5 py-28 md:grid-cols-2 md:px-10">
        <div>
          <h2 className="display max-w-[14ch] text-[clamp(2rem,5vw,4rem)] leading-[1.02]">The contact form.</h2>
          <p className="mt-6 max-w-[44ch] text-[17px] leading-[1.55] text-muted">
            This form posts to the site&apos;s own server code. No mail key is set on this test page, so a correct message
            is checked and then refused with a plain notice.
          </p>
        </div>
        <ContactForm />
      </section>

      <section className="flex min-h-[70svh] flex-col items-center justify-center gap-6 border-t border-line px-5">
        <p className="label">Click for a sound</p>
        <Magnetic className="inline-block p-8">
          <Sound click="/sounds/ui/click1.ogg" hover="/sounds/ui/rollover2.ogg">
            <a
              href="#top"
              data-cursor="Top"
              className="inline-flex min-h-11 items-center gap-3 bg-accent px-8 py-5 font-mono text-[14px] text-ground"
            >
              Back to the top
              <ArrowRight aria-hidden className="size-4 -rotate-90" />
            </a>
          </Sound>
        </Magnetic>
      </section>
    </main>
  );
}
