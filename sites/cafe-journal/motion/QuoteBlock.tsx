"use client";

import { gsap, SplitText, useMotion } from "./core";

type Props = {
  quote: string;
  name: string;
  role?: string;
  heading?: string;
  /** Small label above the heading. */
  label?: string;
  className?: string;
};

/* A testimonial. The quote rises line by line out of a mask, then the name settles in. */
export function QuoteBlock({ quote, name, role, heading, label, className = "" }: Props) {
  const ref = useMotion<HTMLElement>(
    ({ root, motion }) => {
      if (!motion) return;
      const text = root.querySelector<HTMLElement>("[data-quote]");
      const who = root.querySelector("figcaption");
      if (!text) return;
      SplitText.create(text, {
        type: "lines",
        mask: "lines",
        autoSplit: true,
        // No aria-label: it is not allowed on a paragraph, and whole lines read well as they are.
        aria: "none",
        onSplit: (self) => {
          gsap.set(text, { visibility: "visible" });
          const tl = gsap.timeline({ scrollTrigger: { trigger: text, start: "top 85%", once: true } });
          tl.from(self.lines, { yPercent: 100, duration: 0.8, stagger: 0.12, ease: "expo.out" });
          if (who) tl.from(who, { opacity: 0, y: 12, duration: 0.6, ease: "expo.out", clearProps: "transform,opacity" }, "-=0.3");
          return tl;
        },
      });
    },
    [quote],
  );

  return (
    <section ref={ref} data-block="QuoteBlock" className={`px-5 py-24 md:px-10 md:py-32 ${className}`}>
      {(label || heading) && (
        <header className="mb-12 flex flex-col gap-4 md:mb-16" data-final>
          {label && <span className="label">{label}</span>}
          {heading && <h2 className="display max-w-[20ch] text-[clamp(2rem,5vw,4rem)] leading-[0.95] text-balance break-words">{heading}</h2>}
        </header>
      )}
      <figure className="flex flex-col gap-8 md:max-w-[56rem]" data-final>
        <blockquote>
          <p data-quote data-reveal className="display text-[clamp(1.6rem,4vw,3rem)] leading-[1.1] text-balance break-words">
            {quote}
          </p>
        </blockquote>
        <figcaption className="flex flex-col gap-1">
          <span>{name}</span>
          {role && <span className="label">{role}</span>}
        </figcaption>
      </figure>
    </section>
  );
}
