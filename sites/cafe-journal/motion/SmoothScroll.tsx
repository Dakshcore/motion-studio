"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { gsap, ScrollTrigger } from "./core";

/*
  Smooth scroll for the whole page. Mount once, in the root layout.
  Lenis keeps native scroll and smooths it; it reports every scroll to ScrollTrigger and is
  driven by GSAP's ticker so both share one clock. Not started under reduced motion.
*/
export function SmoothScroll({ lerp = 0.1 }: { lerp?: number }) {
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const lenis = new Lenis({ lerp, anchors: true });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      return () => {
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    });
    return () => mm.revert();
  }, [lerp]);

  return null;
}
