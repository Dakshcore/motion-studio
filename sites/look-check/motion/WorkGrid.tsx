"use client";

import { gsap, useMotion } from "./core";

type Item = { title: string; client?: string; summary?: string; image?: string; href?: string };

type Props = {
  items: Item[];
  heading?: string;
  /** Small label above the heading. */
  label?: string;
  className?: string;
};

/* Case studies in a grid. Cards rise in one after another as the grid enters. An item with no image is a plain bordered panel. */
export function WorkGrid({ items, heading, label, className = "" }: Props) {
  const ref = useMotion<HTMLElement>(({ root, motion }) => {
    if (!motion) return;
    gsap.from(root.querySelectorAll("[data-card]"), {
      y: 48,
      opacity: 0,
      duration: 0.9,
      stagger: 0.12,
      ease: "expo.out",
      clearProps: "transform,opacity",
      scrollTrigger: { trigger: root.querySelector("ul"), start: "top 85%", once: true },
    });
  });

  return (
    <section ref={ref} data-block="WorkGrid" className={`px-5 py-24 md:px-10 md:py-32 ${className}`}>
      {(label || heading) && (
        <header className="mb-12 flex flex-col gap-4 md:mb-16" data-final>
          {label && <span className="label">{label}</span>}
          {heading && <h2 className="display max-w-[20ch] text-[clamp(2rem,5vw,4rem)] leading-[0.95] text-balance break-words">{heading}</h2>}
        </header>
      )}
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-final>
        {items.map((item) => {
          const body = (
            <>
              {item.image && (
                <div className="aspect-[4/3] overflow-hidden border-b border-line">
                  {/* Client images come from anywhere, so no next/image here. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.image} alt={item.title} loading="lazy" className="h-full w-full object-cover" />
                </div>
              )}
              <div className="flex flex-1 flex-col gap-3 p-6">
                {item.client && <span className="label">{item.client}</span>}
                <h3 className="display text-[1.5rem] leading-tight break-words">{item.title}</h3>
                {item.summary && <p className="leading-[1.5] text-muted">{item.summary}</p>}
              </div>
            </>
          );
          const cls = "flex h-full min-w-0 flex-col border border-line";
          return (
            <li key={item.title} data-card className="min-w-0">
              {item.href ? (
                <a href={item.href} className={`${cls} transition-colors hover:border-accent`}>
                  {body}
                </a>
              ) : (
                <div className={cls}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
