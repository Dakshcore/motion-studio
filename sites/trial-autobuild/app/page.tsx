import { ClipReveal, LineReveal, Magnetic, PinScrub, Tilt } from "@/motion";
import { ShaderHero } from "@/motion/ShaderHero";

const BEATS = [
  {
    title: "Center.",
    body: "The wheel spins. Both hands find the clay and still it before anything else happens.",
  },
  {
    title: "Open and pull.",
    body: "A thumb sinks in, and the walls rise thin and even between wet fingers.",
  },
  {
    title: "Shape.",
    body: "A curve gets chosen — a mug's shoulder, a bowl's lip — and held there.",
  },
  {
    title: "Fire.",
    body: "Days later, the kiln turns the clay the colour it will stay.",
  },
];

// Triangular fade: 1 at the beat's centre, 0 at its edges, driven by --p alone.
const beatOpacity = (i: number, total: number) =>
  `clamp(0, calc(1 - abs(var(--p) * ${total} - ${i + 0.5}) * 2), 1)`;

const beatDone = (i: number, total: number) => `clamp(0, calc((var(--p) - ${i / total}) * 1000), 1)`;

const CLASSES = [
  {
    name: "Beginner Wheel",
    when: "Saturday mornings",
    body: "Two hours at the wheel. Clay, glaze, and a firing are included — bring nothing but your hands.",
  },
  {
    name: "Weekend Intensive",
    when: "Saturday and Sunday",
    body: "For anyone who wants more time at the wheel than one morning gives. Same studio, same wheel, two days.",
  },
  {
    name: "Private Session",
    when: "By arrangement",
    body: "Book the studio for two. Good for a date, a birthday, or a quiet afternoon away from a screen.",
  },
];

const PIECES = [
  { n: "01", name: "Mugs", body: "A good weight in the hand, glazed inside and out." },
  { n: "02", name: "Bowls", body: "Wide rims, made for soup you eat slowly." },
  { n: "03", name: "Plates", body: "Stack three deep. All of them dishwasher fine." },
  { n: "04", name: "Pitchers", body: "Thrown in small batches. Usually the first to sell." },
];

const CONTACT_EMAIL = "hello@tidewaterceramics.com";

export default function Home() {
  return (
    <main>
      <section className="relative flex h-[100svh] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <ShaderHero colors={["#0f0f0d", "#ff5b24", "#eceae2"]} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/85 to-transparent" />
        <p className="label relative mb-4">Tidewater Ceramics — on the harbour</p>
        <LineReveal
          as="h1"
          trigger="load"
          className="display relative max-w-[16ch] text-[clamp(2.6rem,9vw,7rem)] leading-[1.02]"
        >
          Sit down at the wheel this weekend.
        </LineReveal>
      </section>

      <section className="grid gap-10 px-5 py-32 md:grid-cols-2 md:px-10">
        <LineReveal className="max-w-[44ch] text-[22px] leading-[1.45]">
          Tidewater Ceramics is a two-person studio down by the harbour. We teach small
          wheel-throwing classes on weekends, and keep a short run of tableware on the shelf —
          thrown, glazed, and fired right here between classes.
        </LineReveal>
        <ClipReveal from="bottom" className="aspect-[4/5]">
          <div className="flex h-full w-full flex-col items-center justify-center gap-4 border border-line bg-ground/60 px-8 text-center">
            <p className="label">Made by hand</p>
            <p className="display text-[clamp(1.6rem,3vw,2.4rem)] leading-tight">
              Centred by hand, not by machine.
            </p>
          </div>
        </ClipReveal>
      </section>

      <section className="px-5 pt-20 md:px-10">
        <LineReveal className="label">The signature moment</LineReveal>
        <LineReveal as="h2" className="display mt-3 max-w-[20ch] text-[clamp(1.8rem,4vw,3rem)]">
          How a pot gets made
        </LineReveal>
      </section>

      <PinScrub
        length={3}
        className="relative flex h-[100svh] flex-col items-center justify-center gap-10 px-5 text-center md:px-10"
      >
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

      <section className="px-5 pt-32 md:px-10">
        <LineReveal className="label">Weekend classes</LineReveal>
        <LineReveal as="h2" className="display mt-3 max-w-[24ch] text-[clamp(1.8rem,4vw,3rem)]">
          Two hours at the wheel, most Saturdays.
        </LineReveal>
      </section>

      <section className="grid gap-6 px-5 py-16 md:grid-cols-3 md:px-10">
        {CLASSES.map((c) => (
          <ClipReveal key={c.name} from="bottom" className="h-full">
            <Tilt max={8} className="h-full">
              <article className="flex h-full flex-col gap-4 border border-line p-8">
                <p className="label">{c.when}</p>
                <h3 className="display text-[clamp(1.4rem,2.6vw,1.8rem)]">{c.name}</h3>
                <p className="text-[16px] leading-[1.5] text-muted">{c.body}</p>
              </article>
            </Tilt>
          </ClipReveal>
        ))}
      </section>

      <section className="px-5 py-32 md:px-10">
        <LineReveal className="label">From the shelf</LineReveal>
        <LineReveal as="h2" className="display mt-3 max-w-[24ch] text-[clamp(1.8rem,4vw,3rem)]">
          A small run of tableware
        </LineReveal>
        <ClipReveal from="bottom" className="mt-10">
          <dl className="divide-y divide-line border-y border-line">
            {PIECES.map((p) => (
              <div key={p.name} className="flex flex-wrap items-baseline gap-4 py-6 md:gap-8">
                <dt className="label w-10 shrink-0">{p.n}</dt>
                <dt className="display w-full shrink-0 text-[22px] md:w-[10ch]">{p.name}</dt>
                <dd className="max-w-[44ch] text-[16px] leading-[1.5] text-muted">{p.body}</dd>
              </div>
            ))}
          </dl>
        </ClipReveal>
      </section>

      <section className="flex h-[70svh] flex-col items-center justify-center gap-8 px-5 text-center">
        <p className="label">Ready when you are</p>
        <Magnetic className="inline-block p-10">
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="inline-block bg-accent px-8 py-5 font-mono text-[14px] text-ground"
          >
            Book a class
          </a>
        </Magnetic>
        <p className="text-[16px] text-muted">
          Or write to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-ink underline">
            {CONTACT_EMAIL}
          </a>
        </p>
      </section>

      <footer className="border-t border-line px-5 py-10 md:px-10">
        <p className="label">Tidewater Ceramics — down by the harbour</p>
      </footer>
    </main>
  );
}
