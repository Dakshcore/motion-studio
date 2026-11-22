import { HorizontalTrack, LineReveal, Magnetic, VideoHero, VideoScrub } from "@/motion";
import { ShaderHero } from "@/motion/ShaderHero";
import { ShardScene } from "@/motion/ShardScene";

// Placeholder. Replace before publishing (see brief.md, Open items).
const CONTACT = "mailto:hello@example.com";

const builds: Array<{ kind: string; title: string; text: string }> = [
  {
    kind: "Scroll",
    title: "Stories you scroll through",
    text: "A section holds still while the scroll plays it, one beat at a time. Good for explaining a product or a process.",
  },
  {
    kind: "3D",
    title: "Objects you can move",
    text: "A real 3D form in the page that turns, breaks or builds as the visitor scrolls. You just used one.",
  },
  {
    kind: "Shader",
    title: "Colour that is alive",
    text: "A background drawn live in your brand colours. It reacts to the pointer and never loops.",
  },
  {
    kind: "Type",
    title: "Words that arrive",
    text: "Headlines that rise line by line as they come into view. The text stays real text for search and screen readers.",
  },
];

const steps: Array<[string, string]> = [
  ["Brief", "We write down who the site is for, what it must do, and the one moment people should remember."],
  ["Concept", "You see the look and the signature motion working in a browser before the full build starts."],
  ["Build", "The whole site is built around that moment. You get a private link to review as it grows."],
  ["Launch", "It goes live on your domain. The code and the hosting account are yours."],
];

export default function Home() {
  return (
    <main>
      {/* Hero */}
      <section className="relative flex h-[100svh] flex-col justify-between overflow-hidden px-5 py-6 md:px-10">
        <ShaderHero colors={["#0b0a09", "#4a2504", "#ffab2e"]} speed={0.7} grain={0.08} />
        <div className="absolute inset-0 bg-linear-to-t from-ground via-ground/40 to-ground/60" />

        <header className="relative flex items-baseline justify-between">
          <p className="font-mono text-[13px] tracking-[0.1em] uppercase">Afterframe</p>
          <a href={CONTACT} className="font-mono text-[13px] tracking-[0.1em] uppercase underline-offset-4 hover:underline">
            Start a project
          </a>
        </header>

        <div className="relative">
          <LineReveal as="h1" trigger="load" duration={0.9} stagger={0.12} className="display text-[clamp(4.5rem,19vw,19rem)]">
            Websites that move.
          </LineReveal>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
            <LineReveal trigger="load" delay={0.5} className="max-w-[38ch] text-[19px] leading-[1.45]">
              A studio for brands that want a site people remember. Scroll, type and 3D, built by hand.
            </LineReveal>
            <p className="label">Scroll</p>
          </div>
        </div>
      </section>

      {/* Why */}
      <section className="grid gap-10 px-5 py-36 md:grid-cols-12 md:px-10">
        <p className="label md:col-span-3">Why motion</p>
        <LineReveal as="h2" className="max-w-[24ch] text-[clamp(1.8rem,3.6vw,3.4rem)] leading-[1.12] md:col-span-9">
          People decide in seconds whether a site is worth their time. Motion is how a page shows care before a
          single word is read.
        </LineReveal>
      </section>

      {/* Signature moment */}
      <ShardScene length={2.5} color="#ece7dd" accent="#ffab2e">
        <div className="flex h-full flex-col justify-between px-5 py-8 md:px-10">
          <p className="label">Keep scrolling. Move your pointer.</p>
          <div className="relative h-[1.9em] text-[clamp(3rem,11vw,11rem)]">
            <h2 className="display absolute bottom-0 left-0" style={{ opacity: "calc(1 - var(--p) * 2.6)" }}>
              Most sites sit still.
            </h2>
            <p
              className="display absolute right-0 bottom-0 text-right text-accent"
              style={{ opacity: "calc(var(--p) * 2.6 - 1.4)" }}
            >
              Yours will move.
            </p>
          </div>
        </div>
      </ShardScene>

      {/* What we build */}
      <section className="px-5 pt-36 pb-12 md:px-10">
        <p className="label">What we build</p>
        <LineReveal as="h2" className="display mt-4 text-[clamp(3rem,9vw,9rem)]">
          Four kinds of motion.
        </LineReveal>
      </section>
      <HorizontalTrack className="border-y border-line">
        {builds.map((b) => (
          <article
            key={b.kind}
            className="flex h-full w-[86vw] shrink-0 flex-col justify-between border-l border-line px-5 py-10 first:border-l-0 md:w-[46vw] md:px-10"
          >
            <p className="label !text-accent">{b.kind}</p>
            <div>
              <h3 className="display max-w-[12ch] text-[clamp(2.6rem,6vw,6rem)]">{b.title}</h3>
              <p className="mt-6 max-w-[40ch] text-[18px] leading-[1.5] text-muted">{b.text}</p>
            </div>
          </article>
        ))}
      </HorizontalTrack>

      {/* Film. Placeholder clip: replace with output from the video generator (see brief.md). */}
      <VideoScrub src="/video/placeholder-scrub.mp4" poster="/video/placeholder-poster.jpg" length={2.5}>
        <div className="absolute inset-0 bg-linear-to-t from-ground/80 via-transparent to-ground/50" />
        <div className="relative flex h-full flex-col justify-between px-5 py-8 md:px-10">
          <p className="label">Film. Scroll to play, scroll back to rewind.</p>
          <div className="relative h-[1.9em] text-[clamp(3rem,11vw,11rem)]">
            <h2 className="display absolute bottom-0 left-0" style={{ opacity: "calc(1 - var(--p) * 2.6)" }}>
              You hold the reel.
            </h2>
            <p
              className="display absolute right-0 bottom-0 text-right text-accent"
              style={{ opacity: "calc(var(--p) * 2.6 - 1.4)" }}
            >
              Frame by frame.
            </p>
          </div>
        </div>
      </VideoScrub>

      {/* Process */}
      <section className="grid gap-10 px-5 py-36 md:grid-cols-12 md:px-10">
        <p className="label md:col-span-3">How it goes</p>
        <ol className="md:col-span-9">
          {steps.map(([name, text]) => (
            <li key={name} className="grid gap-x-10 gap-y-2 border-t border-line py-8 last:border-b md:grid-cols-[14rem_1fr]">
              <h3 className="display text-[2.6rem]">{name}</h3>
              <LineReveal className="max-w-[46ch] text-[19px] leading-[1.5] text-muted">{text}</LineReveal>
            </li>
          ))}
        </ol>
      </section>

      {/* Contact */}
      <section className="relative flex min-h-[100svh] flex-col justify-between overflow-hidden px-5 pt-24 pb-6 md:px-10">
        {/* Placeholder clip: replace with output from the video generator. */}
        <VideoHero src="/video/placeholder-loop.mp4" poster="/video/placeholder-poster.jpg" />
        <div className="absolute inset-0 bg-ground/70" />
        <div className="relative">
          <p className="label">Start</p>
          <LineReveal as="h2" className="display mt-4 text-[clamp(4rem,16vw,16rem)]">
            Have a site in mind?
          </LineReveal>
          <Magnetic className="mt-8 -ml-6 inline-block p-6">
            <a href={CONTACT} className="inline-block bg-accent px-9 py-5 font-mono text-[14px] tracking-[0.08em] text-ground uppercase">
              Start a project
            </a>
          </Magnetic>
        </div>
        <footer className="relative flex items-baseline justify-between border-t border-line pt-5">
          <p className="label">Afterframe</p>
          <p className="label">Websites that move</p>
        </footer>
      </section>
    </main>
  );
}
