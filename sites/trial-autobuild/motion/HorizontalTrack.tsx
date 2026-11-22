"use client";

import type { ReactNode } from "react";
import { gsap, useMotion } from "./core";

type Props = {
  /** The panels. Give each one a width (for example w-[80vw]) and shrink-0. */
  children: ReactNode;
  className?: string;
  trackClassName?: string;
};

/*
  Vertical scroll moves a row of panels sideways. The section pins for exactly the distance the
  row has to travel. Under reduced motion the row scrolls sideways by hand instead.
*/
export function HorizontalTrack({ children, className = "", trackClassName = "" }: Props) {
  const ref = useMotion<HTMLElement>(({ root, motion }) => {
    if (!motion) return;
    const track = root.firstElementChild as HTMLElement | null;
    if (!track) return;
    const dist = () => Math.max(0, track.scrollWidth - window.innerWidth);
    gsap.to(track, {
      x: () => -dist(),
      ease: "none",
      scrollTrigger: {
        trigger: root,
        start: "top top",
        end: () => `+=${dist()}`,
        pin: true,
        scrub: true,
        invalidateOnRefresh: true,
      },
    });
  });

  return (
    <section ref={ref} data-block="HorizontalTrack" data-track className={`h-[100svh] overflow-hidden ${className}`}>
      <div data-final className={`flex h-full w-max ${trackClassName}`}>{children}</div>
    </section>
  );
}
