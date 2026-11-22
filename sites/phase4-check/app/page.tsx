import { CharReveal, ClipReveal, LineReveal, Magnetic, PinScrub, ScrambleText, ShaderFill, Tilt } from "@/motion";

const BEATS = [
  {
    title: "Listen.",
    body: "Every bike comes in with its own noise, its own story. We start by listening to what yours is telling us.",
  },
  {
    title: "Look closer.",
    body: "Brakes, gears, wheels, frame — checked by hand before anything is touched.",
  },
  {
    title: "Work it through.",
    body: "Tune-ups and repairs, done one bike at a time, by the two of us, not on a conveyor belt.",
  },
  {
    title: "Hand it back.",
    body: "A city bike that rides the way it should, back in time for the next ride.",
  },
];

// Triangular fade: 1 at the beat's centre, 0 at its edges, driven by --p alone.
const beatOpacity = (i: number, total: number) =>
  `clamp(0, calc(1 - abs(var(--p) * ${total} - ${i + 0.5}) * 2), 1)`;

const beatDone = (i: number, total: number) => `clamp(0, calc((var(--p) - ${i / total}) * 1000), 1)`;

const SERVICES = [
  {
    name: "Tune-ups",
    body: "A full check and adjustment — brakes, gears, wheels, chain — so a city bike for the daily ride feels right again.",
  },
  {
    name: "Repairs",
    body: "From a slipped chain to a buckled wheel, fixed properly, not patched over.",
  },
];

export default function Home() {
  return (
    <main>
      <section className="relative flex h-[100svh] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <ShaderFill kind="grain" colors={["#101214", "#3ddc84", "#f1efe8"]} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/90 to-transparent" />
        <p className="label relative mb-4">Fixture Cycle Works</p>
        <LineReveal
          as="h1"
          trigger="load"
          className="display relative max-w-[16ch] text-[clamp(2.4rem,8vw,6.4rem)] leading-[0.98]"
        >
          Your city bike, looked after properly.
        </LineReveal>
        <LineReveal className="relative mt-6 max-w-[38ch] text-[18px] leading-[1.5] text-muted">
          A two-person repair shop. Tune-ups and repairs for city bikes, done with care.
        </LineReveal>
      </section>

      <section className="grid gap-10 px-5 py-32 md:grid-cols-2 md:px-10">
        <LineReveal className="max-w-[44ch] text-[22px] leading-[1.45]">
          Fixture Cycle Works is run by two people who work on one bike at a time. No queue of
          jobs rushed through — every repair is checked by hand before it goes back out the door.
        </LineReveal>
        <ClipReveal from="bottom" className="aspect-[4/5] bg-line">
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-10 text-center">
            <p className="label">Two people.</p>
            <p className="display text-[clamp(1.8rem,3vw,2.6rem)] leading-[1.1]">
              Every repair checked by hand.
            </p>
          </div>
        </ClipReveal>
      </section>

      <section className="px-5 pt-10 pb-6 md:px-10">
        <CharReveal as="h2" className="display max-w-[20ch] text-[clamp(1.8rem,4vw,3rem)]">
          What we do
        </CharReveal>
      </section>

      <section className="grid gap-6 px-5 py-10 md:grid-cols-2 md:px-10">
        {SERVICES.map((s) => (
          <ClipReveal key={s.name} from="bottom" className="h-full">
            <Tilt max={8} className="h-full">
              <article className="flex h-full flex-col gap-4 border border-line p-8">
                <h3 className="display text-[clamp(1.4rem,2.6vw,1.8rem)]">{s.name}</h3>
                <p className="text-[16px] leading-[1.5] text-muted">{s.body}</p>
              </article>
            </Tilt>
          </ClipReveal>
        ))}
      </section>

      <PinScrub
        length={3}
        className="relative flex h-[100svh] flex-col items-center justify-center gap-10 px-5 text-center md:px-10"
      >
        <p className="label">The care behind every repair</p>
        <div className="relative h-[16rem] w-full max-w-xl md:h-[11rem]">
          {BEATS.map((beat, i) => (
            <div
              key={beat.title}
              className="absolute inset-0 flex flex-col items-center justify-center gap-3"
              style={{ opacity: beatOpacity(i, BEATS.length) }}
            >
              <h3 className="display text-[clamp(2rem,6vw,3.4rem)]">{beat.title}</h3>
              <p className="max-w-[32ch] text-[17px] leading-[1.5] text-muted">{beat.body}</p>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3" aria-hidden="true">
          {BEATS.map((beat, i) => (
            <span key={beat.title} className="relative h-2 w-2 rounded-full bg-line">
              <span
                className="absolute inset-0 rounded-full bg-accent"
                style={{ opacity: beatDone(i, BEATS.length) }}
              />
            </span>
          ))}
        </div>
      </PinScrub>

      <section className="flex flex-col items-center gap-6 px-5 py-32 text-center md:px-10">
        <ScrambleText text="BOOK A REPAIR" trigger="scroll" className="label" />
        <LineReveal as="h2" className="display max-w-[20ch] text-[clamp(1.8rem,4vw,2.8rem)]">
          Local riders, write to us to book a time.
        </LineReveal>
        <Magnetic className="inline-block p-10">
          <a
            href="mailto:repairs@fixture-cycle.test"
            className="inline-block bg-accent px-8 py-5 font-mono text-[14px] text-ground"
          >
            repairs@fixture-cycle.test
          </a>
        </Magnetic>
        <LineReveal className="text-[14px] text-muted">Open Test hours: Tuesday to Saturday, 9 to 5</LineReveal>
      </section>
    </main>
  );
}
