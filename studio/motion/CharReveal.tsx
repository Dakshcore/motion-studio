"use client";

import type { ElementType, ReactNode } from "react";
import { gsap, SplitText, useMotion } from "./core";

type Props = {
  children: ReactNode;
  as?: ElementType;
  /** "scroll" reveals when the text enters the viewport, "load" at once, "scrub" ties it to the scroll position. */
  trigger?: "scroll" | "load" | "scrub";
  /** Where the stagger starts. */
  from?: "start" | "center" | "end" | "random";
  duration?: number;
  /** Seconds between letters. */
  stagger?: number;
  delay?: number;
  className?: string;
};

/*
  A headline whose letters rise one by one out of a mask (GSAP SplitText, split into
  characters). For one short line of display type. Use LineReveal for paragraphs.
  With trigger="scrub" the letters follow the scroll instead of playing once.
*/
export function CharReveal({
  children,
  as: Tag = "h2",
  trigger = "scroll",
  from = "start",
  duration = 0.8,
  stagger = 0.03,
  delay = 0,
  className,
}: Props) {
  const ref = useMotion<HTMLElement>(
    ({ root, motion }) => {
      if (!motion) return;
      SplitText.create(root, {
        // Words stay whole so a line never breaks inside one.
        type: "words,chars",
        mask: "words",
        autoSplit: true,
        // On a heading SplitText gives screen readers the whole text through aria-label. Any
        // other tag may not carry aria-label, so there the letters are left as plain text.
        aria: /^H[1-6]$/.test(root.tagName) ? "auto" : "none",
        onSplit: (self) => {
          gsap.set(root, { visibility: "visible" });
          const scrub = trigger === "scrub";
          return gsap.from(self.chars, {
            yPercent: 110,
            rotate: scrub ? 0 : 6,
            duration: scrub ? 1 : duration,
            stagger: { each: scrub ? 0.15 : stagger, from },
            delay: scrub ? 0 : delay,
            ease: scrub ? "none" : "expo.out",
            scrollTrigger:
              trigger === "load"
                ? undefined
                : scrub
                  ? { trigger: root, start: "top 90%", end: "top 45%", scrub: true }
                  : { trigger: root, start: "top 85%", once: true },
          });
        },
      });
    },
    [trigger, from, duration, stagger, delay],
  );

  return (
    <Tag ref={ref} data-block="CharReveal" data-final data-reveal className={className}>
      {children}
    </Tag>
  );
}
