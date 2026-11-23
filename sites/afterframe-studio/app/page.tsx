import { FaqList, HorizontalTrack, LineReveal, Magnetic, PricingTiers, ProcessSteps, ShaderFill } from "@/motion";
import { ShaderHero } from "@/motion/ShaderHero";
import { ShardScene } from "@/motion/ShardScene";

// [CLIENT: contact address for the site]
const CONTACT = "mailto:";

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

const steps = [
  { title: "Brief", text: "We write down who the site is for, what it must do, and the one moment people should remember." },
  { title: "Concept", text: "You see the look and the signature motion working in a browser before the full build starts." },
  { title: "Build", text: "The whole site is built around that moment. You get a private link to review as it grows." },
  { title: "Launch", text: "It goes live on your domain. The code and the hosting account are yours." },
];

const tiers = [
  {
    name: "Concept",
    price: "[CLIENT: price for this tier]",
    note: "[CLIENT: typical timeline]",
    includes: ["A brief and a concept review", "The look: colour, type, one signature motion moment", "A working preview in your browser"],
  },
  {
    name: "Full build",
    price: "[CLIENT: price for this tier]",
    note: "[CLIENT: typical timeline]",
    includes: ["Everything in Concept", "The whole site built around the signature moment", "A private review link as it grows", "Launch on your domain"],
    featured: true,
    cta: { label: "Start a project", href: CONTACT },
  },
  {
    name: "Partner",
    price: "[CLIENT: price for this tier]",
    note: "[CLIENT: typical timeline]",
    includes: ["Everything in Full build", "[CLIENT: what ongoing work is included]"],
  },
];

const faqs = [
  {
    q: "How long does a build take?",
    a: "It depends on the site and the signature moment. [CLIENT: typical timeline to quote here].",
  },
  {
    q: "What does it cost?",
    a: "It depends on scope. [CLIENT: pricing approach to quote here].",
  },
  {
    q: "Will I own the code and the site?",
    a: "Yes. The code and the hosting account are yours once the project is handed over.",
  },
  {
    q: "Do I need to supply photos or video?",
    a: "No. Colour, type and motion can carry a page on their own until there is real work or footage to show.",
  },
  {
    q: "What if I don't like how it looks part way through?",
    a: "You get a private link to review the build as it grows, before launch, so nothing goes live unseen.",
  },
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
          <a
            href={CONTACT}
            className="-my-3 py-3 font-mono text-[13px] tracking-[0.1em] uppercase underline-offset-4 hover:underline"
          >
            Start a project
          </a>
        </header>

        <div className="relative">
          <LineReveal as="h1" trigger="load" duration={0.9} stagger={0.12} className="display text-[clamp(4.5rem,19vw,19rem)]">
            Websites that move.
          </LineReveal>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
            <LineReveal trigger="load" delay={0.5} className="max-w-[38ch] text-[19px] leading-[1.45]">
              A studio that sells motion websites by being one: scroll, type, pointer and 3D, built and handed over.
            </LineReveal>
            <p className="label">Scroll</p>
          </div>
        </div>
      </section>

      {/* Why */}
      <section className="grid gap-10 px-5 py-36 md:grid-cols-12 md:px-10">
        <p className="label md:col-span-3">Why motion</p>
        <LineReveal as="h2" className="max-w-[24ch] text-[clamp(1.8rem,3.6vw,3.4rem)] leading-[1.12] md:col-span-9">
          Founders and brand owners decide in seconds whether a site is worth their time. Motion is how a page shows
          care before a single word is read.
        </LineReveal>
      </section>

      {/* Signature moment */}
      <ShardScene length={2.5} color="#ece7dd" accent="#ffab2e" lines={["Most sites sit still", "Yours will move"]}>
        <div className="flex h-full flex-col justify-start px-5 pt-8 md:px-10">
          <p className="label">Keep scrolling. Move your pointer.</p>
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

      {/* Process */}
      <ProcessSteps label="How it goes" heading="From brief to launch." steps={steps} className="border-b border-line" />

      {/* Pricing */}
      <PricingTiers label="Pricing" heading="Pick a way in." tiers={tiers} />

      {/* FAQ */}
      <FaqList label="Questions" heading="Clients ask us this." items={faqs} className="border-t border-line" />

      {/* Contact */}
      <section className="relative flex min-h-[100svh] flex-col justify-between overflow-hidden px-5 pt-24 pb-6 md:px-10">
        <ShaderFill kind="rays" colors={["#0b0a09", "#4a2504", "#ffab2e"]} speed={0.5} />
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
          <p className="label mt-6">[CLIENT: contact address for the site]</p>
        </div>
        <footer className="relative flex items-baseline justify-between border-t border-line pt-5">
          <p className="label">Afterframe</p>
          <p className="label">Websites that move</p>
        </footer>
      </section>
    </main>
  );
}
