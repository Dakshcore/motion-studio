"use client";

import type { ElementType, ReactNode } from "react";
import { gsap, SplitText, useMotion } from "./core";

type Props = {
  children: ReactNode;
  /** Tag to render. Keep headings as real headings. */
  as?: ElementType;
  /** "scroll" reveals when the text enters the viewport, "load" reveals at once. */
  trigger?: "scroll" | "load";
  duration?: number;
  stagger?: number;
  delay?: number;
  className?: string;
};

/*
  Text rises line by line out of a mask. SplitText re-splits on resize and font load.
  The element carries data-reveal so motion.css can hide it until the split is ready.
*/
export function LineReveal({
  children,
  as: Tag = "p",
  trigger = "scroll",
  duration = 0.6,
  stagger = 0.1,
  delay = 0,
  className,
}: Props) {
  const ref = useMotion<HTMLElement>(
    ({ root, motion }) => {
      if (!motion) return;
      SplitText.create(root, {
        type: "lines",
        mask: "lines",
        autoSplit: true,
        // No aria-label: it is not allowed on a paragraph, and whole lines read well as they are.
        aria: "none",
        onSplit: (self) => {
          gsap.set(root, { visibility: "visible" });
          return gsap.from(self.lines, {
            yPercent: 100,
            duration,
            stagger,
            delay,
            ease: "expo.out",
            scrollTrigger: trigger === "scroll" ? { trigger: root, start: "top 85%", once: true } : undefined,
          });
        },
      });
    },
    [trigger, duration, stagger, delay],
  );

  return (
    <Tag ref={ref} data-block="LineReveal" data-final data-reveal className={className}>
      {children}
    </Tag>
  );
}
