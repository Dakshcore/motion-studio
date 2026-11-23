import { CharReveal, ClipReveal, LineReveal, Magnetic } from "@/motion";
import { ShaderFill } from "@/motion/ShaderFill";
import { StoryBeats } from "./StoryBeats";

const STORY_BEATS = [
  "Every bike starts with a look-over: brakes, gears, tyres, chain.",
  "Worn parts come off. Nothing is reused that could let you down.",
  "The gears are adjusted, the chain cleaned and oiled.",
  "The brakes are set true, and the wheels checked for a true spin.",
  "A test ride outside, then it's ready to collect.",
];

export default function Home() {
  return (
    <main>
      <section className="relative flex h-[100svh] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <ShaderFill kind="grain" colors={["#101214", "#3ddc84", "#f1efe8"]} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/90 to-transparent" />
        <p className="label relative mb-4">Fixture Cycle Works</p>
        <CharReveal
          as="h1"
          trigger="load"
          className="display relative max-w-[16ch] text-[clamp(2.4rem,8vw,7rem)] leading-[0.96] uppercase"
        >
          Steady hands for the bike you ride every day.
        </CharReveal>
        <LineReveal className="relative mt-6 max-w-[42ch] text-[18px] leading-[1.5] text-muted">
          Repairs and tune-ups for city bikes, done with care, by two people who get to know your
          bike.
        </LineReveal>
      </section>

      <section className="grid gap-10 px-5 py-28 md:grid-cols-2 md:px-10">
        <LineReveal className="max-w-[46ch] text-[22px] leading-[1.45]">
          Fixture Cycle Works is a two-person repair shop for city bikes. Bring in a bike that is
          slipping, squeaking, or just due for a check, and it goes home riding the way it should.
        </LineReveal>
        <ClipReveal from="bottom" className="aspect-[4/5]">
          <div className="flex h-full w-full flex-col justify-between bg-line p-8">
            <p className="label">What we do</p>
            <ul className="label flex flex-col gap-2 text-ink">
              <li>Full tune-ups</li>
              <li>Brake and gear adjustment</li>
              <li>Chain and drivetrain service</li>
              <li>Flat and puncture repairs</li>
            </ul>
          </div>
        </ClipReveal>
      </section>

      <StoryBeats beats={STORY_BEATS} />

      <section className="flex flex-col items-center gap-10 px-5 py-28 text-center md:px-10">
        <LineReveal as="h2" className="display max-w-[20ch] text-[clamp(1.8rem,5vw,3.2rem)] leading-tight">
          Book a repair
        </LineReveal>
        <LineReveal className="max-w-[40ch] text-[18px] leading-[1.5] text-muted">
          Write to the shop with your bike and what it needs. Open Test fixture answer: Monday to Friday, 9 to 5.
        </LineReveal>
        <Magnetic className="inline-block p-6">
          <a href="mailto:" className="inline-block bg-accent px-8 py-5 font-mono text-[14px] text-ground">
            Email the shop
          </a>
        </Magnetic>
        <p className="label">fixture@example.com</p>
      </section>

      <footer className="flex flex-col items-center justify-between gap-2 px-5 py-8 text-center text-[12px] md:flex-row md:px-10">
        <span className="label">Fixture Cycle Works</span>
        <span className="label">Test fixture answer: Monday to Friday, 9 to 5</span>
      </footer>
    </main>
  );
}
