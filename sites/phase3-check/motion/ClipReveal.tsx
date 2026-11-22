"use client";

import type { ReactNode } from "react";
import { gsap, useMotion } from "./core";

type Props = {
  /** Usually an image or a video. */
  children: ReactNode;
  /** The edge the cover wipes away from. */
  from?: "bottom" | "top" | "left" | "right";
  duration?: number;
  className?: string;
};

const START = {
  bottom: "inset(100% 0% 0% 0%)",
  top: "inset(0% 0% 100% 0%)",
  left: "inset(0% 100% 0% 0%)",
  right: "inset(0% 0% 0% 100%)",
};

/* Uncovers its content with a clip-path wipe while the content settles from a slight zoom. */
export function ClipReveal({ children, from = "bottom", duration = 1.2, className }: Props) {
  const ref = useMotion<HTMLDivElement>(
    ({ root, motion }) => {
      if (!motion) return;
      const inner = root.firstElementChild;
      const tl = gsap.timeline({
        defaults: { duration, ease: "expo.out" },
        scrollTrigger: { trigger: root, start: "top 80%", once: true },
      });
      tl.fromTo(root, { clipPath: START[from] }, { clipPath: "inset(0% 0% 0% 0%)", clearProps: "clipPath" }, 0);
      if (inner) tl.from(inner, { scale: 1.25, clearProps: "transform" }, 0);
    },
    [from, duration],
  );

  return (
    <div ref={ref} data-block="ClipReveal" data-final className={`overflow-hidden ${className ?? ""}`}>
      {children}
    </div>
  );
}
