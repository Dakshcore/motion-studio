"use client";

import { gsap, useMotion } from "./core";

type Props = {
  steps: Array<{ title: string; text: string }>;
  heading?: string;
  /** Small label above the heading. */
  label?: string;
  className?: string;
};

/* Numbered steps. A line draws down the side as the section scrolls, and each step reveals when it arrives. */
export function ProcessSteps({ steps, heading, label, className = "" }: Props) {
  const ref = useMotion<HTMLElement>(({ root, motion }) => {
    if (!motion) return;
    const list = root.querySelector("ol");
    const line = root.querySelector("[data-line]");
    if (line && list) {
      gsap.fromTo(
        line,
        { scaleY: 0 },
        { scaleY: 1, ease: "none", scrollTrigger: { trigger: list, start: "top 70%", end: "bottom 70%", scrub: true } },
      );
    }
    root.querySelectorAll("[data-step]").forEach((step) => {
      gsap.from(step, {
        y: 32,
        opacity: 0,
        duration: 0.8,
        ease: "expo.out",
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: step, start: "top 85%", once: true },
      });
    });
  });

  return (
    <section ref={ref} data-block="ProcessSteps" className={`px-5 py-24 md:px-10 md:py-32 ${className}`}>
      {(label || heading) && (
        <header className="mb-12 flex flex-col gap-4 md:mb-16" data-final>
          {label && <span className="label">{label}</span>}
          {heading && <h2 className="display max-w-[20ch] text-[clamp(2rem,5vw,4rem)] leading-[0.95] text-balance break-words">{heading}</h2>}
        </header>
      )}
      <div className="relative" data-final>
        <div className="absolute top-0 bottom-0 left-[0.6rem] w-px bg-line" aria-hidden="true" />
        <div data-line className="absolute top-0 bottom-0 left-[0.6rem] w-px origin-top bg-accent" aria-hidden="true" />
        <ol className="flex flex-col gap-12 md:gap-16">
          {steps.map((step, i) => (
            <li key={step.title} data-step className="grid grid-cols-[1.25rem_1fr] gap-x-6 md:max-w-[52rem] md:grid-cols-[1.25rem_4rem_1fr]">
              <span className="mt-1.5 row-span-2 h-[1.25rem] w-[1.25rem] rounded-full border border-accent bg-ground md:row-span-1" aria-hidden="true" />
              <span className="label col-start-2 mt-2 md:col-start-2">{String(i + 1).padStart(2, "0")}</span>
              <div className="col-start-2 mt-2 flex min-w-0 flex-col gap-2 md:col-start-3 md:mt-0">
                <h3 className="display text-[1.5rem] leading-tight break-words">{step.title}</h3>
                <p className="leading-[1.5] text-muted">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
