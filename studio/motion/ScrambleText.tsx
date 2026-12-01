"use client";

import type { ElementType } from "react";
import { gsap, ScrollTrigger, useMotion } from "./core";

type Props = {
  /** The final text. Plain text only. */
  text: string;
  as?: ElementType;
  /** "scroll" plays when it enters the viewport, "load" at once, "hover" each time the pointer enters. */
  trigger?: "scroll" | "load" | "hover";
  /** Characters used while it settles. */
  chars?: string;
  duration?: number;
  delay?: number;
  className?: string;
};

/*
  Text that settles out of random characters, left to right (GSAP ScrambleTextPlugin).
  Best on short labels, numbers and nav links in a monospace or wide face, where changing
  letters do not shift the line. Screen readers get the final text from a hidden copy, never
  the changing letters. (Not aria-label: it is not allowed on a span or a paragraph.)
*/
export function ScrambleText({
  text,
  as: Tag = "span",
  trigger = "scroll",
  chars = "upperCase",
  duration = 1.2,
  delay = 0,
  className,
}: Props) {
  const ref = useMotion<HTMLElement>(
    ({ root, motion, hover }) => {
      if (!motion) return;
      const inner = root.firstElementChild as HTMLElement;
      const play = () =>
        gsap.fromTo(
          inner,
          { scrambleText: { text: " ", chars, speed: 0.4 } },
          { scrambleText: { text, chars, speed: 0.4, revealDelay: duration * 0.25 }, duration, delay, ease: "none", overwrite: true },
        );

      if (trigger === "hover") {
        if (!hover) return;
        const on = () => {
          gsap.to(inner, { scrambleText: { text, chars, speed: 0.4 }, duration: duration * 0.6, ease: "none", overwrite: true });
        };
        root.addEventListener("pointerenter", on);
        return () => root.removeEventListener("pointerenter", on);
      }
      if (trigger === "load") {
        play();
        return;
      }
      ScrollTrigger.create({ trigger: root, start: "top 90%", once: true, onEnter: () => play() });
    },
    [text, trigger, chars, duration, delay],
  );

  return (
    <Tag ref={ref} data-block="ScrambleText" data-final className={className}>
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{text}</span>
    </Tag>
  );
}
