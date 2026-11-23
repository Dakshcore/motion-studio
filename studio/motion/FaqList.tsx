"use client";

import { gsap, useMotion } from "./core";

type Props = {
  items: Array<{ q: string; a: string }>;
  heading?: string;
  /** Small label above the heading. */
  label?: string;
  className?: string;
};

/*
  Questions and answers in native <details>. It works without JavaScript and under reduced motion.
  Every answer stays in the DOM, so it can be read when closed. With motion on, an answer fades
  and settles in when it opens.
*/
export function FaqList({ items, heading, label, className = "" }: Props) {
  const ref = useMotion<HTMLElement>(({ root, motion }) => {
    if (!motion) return;
    // The toggle event does not bubble, so listen in the capture phase.
    const onToggle = (e: Event) => {
      const el = e.target as HTMLDetailsElement;
      const answer = el.querySelector("[data-answer]");
      if (el.open && answer) {
        gsap.fromTo(answer, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.45, ease: "expo.out", clearProps: "transform,opacity" });
      }
    };
    root.addEventListener("toggle", onToggle, true);
    return () => root.removeEventListener("toggle", onToggle, true);
  });

  return (
    <section ref={ref} data-block="FaqList" className={`px-5 py-24 md:px-10 md:py-32 ${className}`}>
      {(label || heading) && (
        <header className="mb-12 flex flex-col gap-4 md:mb-16" data-final>
          {label && <span className="label">{label}</span>}
          {heading && <h2 className="display max-w-[20ch] text-[clamp(2rem,5vw,4rem)] leading-[0.95] text-balance break-words">{heading}</h2>}
        </header>
      )}
      <div className="border-t border-line md:max-w-[52rem]" data-final>
        {items.map((item) => (
          <details key={item.q} className="group border-b border-line">
            <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 text-[1.125rem] leading-[1.4] marker:hidden [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 break-words">{item.q}</span>
              <span className="mt-0.5 shrink-0 text-accent motion-safe:transition-transform group-open:rotate-45" aria-hidden="true">+</span>
            </summary>
            <div data-answer className="pb-6 leading-[1.55] text-muted md:max-w-[44rem]">
              <p>{item.a}</p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
