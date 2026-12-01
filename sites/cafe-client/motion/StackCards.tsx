"use client";

import { Children, type ReactNode } from "react";
import { gsap, useMotion } from "./core";

type Props = {
  /** The cards. Each direct child is one card. */
  children: ReactNode;
  /** Pixels each card sits below the one before it once stacked. */
  offset?: number;
  /** How much a covered card shrinks, as a fraction of its size. */
  scale?: number;
  /** CSS length where the first card sticks, measured from the top of the screen. */
  top?: string;
  className?: string;
};

/*
  Cards that stack as you scroll. Each card is position: sticky, so the stack works with no
  JavaScript. With motion on, one scrubbed trigger per card shrinks and dims it while the next
  card slides over it. Under reduced motion the cards are a plain list (no sticky).
*/
export function StackCards({ children, offset = 24, scale = 0.06, top = "12vh", className = "" }: Props) {
  const cards = Children.toArray(children);

  const ref = useMotion<HTMLUListElement>(
    ({ root, motion }) => {
      if (!motion) return;
      const items = Array.from(root.children) as HTMLElement[];
      items.forEach((item, i) => {
        const next = items[i + 1];
        const inner = item.firstElementChild;
        if (!next || !inner) return;
        // The next card is done sliding when it reaches its own stick point.
        const stick = () => parseFloat(getComputedStyle(next).top) || 0;
        gsap.to(inner, {
          scale: 1 - scale,
          opacity: 0.6,
          ease: "none",
          transformOrigin: "50% 0%",
          scrollTrigger: {
            trigger: next,
            start: "top bottom",
            end: () => `top ${stick()}px`,
            scrub: true,
            invalidateOnRefresh: true,
          },
        });
      });
    },
    [scale, offset, top],
  );

  return (
    <ul ref={ref} data-block="StackCards" data-final role="list" className={`m-0 list-none p-0 ${className}`}>
      {cards.map((card, i) => (
        <li
          key={i}
          className="sticky mb-[12vh] last:mb-0 motion-reduce:static motion-reduce:mb-6"
          style={{ top: `calc(${top} + ${i * offset}px)` }}
        >
          <div className="will-change-transform">{card}</div>
        </li>
      ))}
    </ul>
  );
}
