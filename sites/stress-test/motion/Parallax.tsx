"use client";

import type { ReactNode } from "react";
import { gsap, useMotion } from "./core";

type Props = {
  children: ReactNode;
  /** How far the layer drifts while it crosses the viewport, as a share of its own height. Negative moves up. */
  speed?: number;
  className?: string;
};

/* A layer that drifts slower or faster than the page. Stack a few with different speeds for depth. */
export function Parallax({ children, speed = -0.2, className }: Props) {
  const ref = useMotion<HTMLDivElement>(
    ({ root, motion }) => {
      if (!motion) return;
      gsap.fromTo(
        root,
        { yPercent: -speed * 50 },
        {
          yPercent: speed * 50,
          ease: "none",
          scrollTrigger: { trigger: root.parentElement ?? root, start: "top bottom", end: "bottom top", scrub: true },
        },
      );
    },
    [speed],
  );

  return (
    <div ref={ref} data-block="Parallax" className={className} style={{ willChange: "transform" }}>
      {children}
    </div>
  );
}
