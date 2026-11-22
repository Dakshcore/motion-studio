"use client";

import type { ReactNode } from "react";
import { ScrollTrigger, useMotion } from "./core";

type Props = {
  children: ReactNode;
  /** How long the section stays pinned, in screen heights. */
  length?: number;
  /** Called with progress 0 to 1 on every scroll update. */
  onProgress?: (progress: number) => void;
  className?: string;
};

/*
  Pins its content and turns scroll into one number. The number is written to the CSS variable
  --p on the element, so children can use it with no JavaScript:
    transform: scaleX(var(--p));   opacity: calc(var(--p) * 2);
  Under reduced motion nothing pins and --p stays at 1 (the final state).
*/
export function PinScrub({ children, length = 2, onProgress, className }: Props) {
  const ref = useMotion<HTMLDivElement>(
    ({ root, motion }) => {
      if (!motion) return;
      const paint = (p: number) => {
        root.style.setProperty("--p", p.toFixed(4));
        onProgress?.(p);
      };
      paint(0);
      ScrollTrigger.create({
        trigger: root,
        start: "top top",
        end: `+=${length * 100}%`,
        pin: true,
        scrub: true,
        onUpdate: (self) => paint(self.progress),
      });
      return () => paint(1);
    },
    [length],
  );

  return (
    <div ref={ref} data-block="PinScrub" data-final className={className} style={{ ["--p" as string]: 1 }}>
      {children}
    </div>
  );
}
