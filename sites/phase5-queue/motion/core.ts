"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";

gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin, MotionPathPlugin, ScrambleTextPlugin, MorphSVGPlugin);

export { gsap, ScrollTrigger, SplitText };

export type MotionContext<T extends HTMLElement> = {
  /** The element the returned ref is attached to. */
  root: T;
  /** False when the visitor asked for reduced motion. Blocks then stay in their final state. */
  motion: boolean;
  /** True on devices with a real pointer that can hover. */
  hover: boolean;
};

/*
  The one hook every block uses. It runs `setup` inside gsap.matchMedia, so every tween,
  ScrollTrigger and SplitText made in it is reverted on unmount or when the media query flips.
  `setup` may return a cleanup for things GSAP does not own (event listeners).

  Rule for blocks: render the final state in markup, animate `from` it, and do nothing when
  `motion` is false.
*/
export function useMotion<T extends HTMLElement = HTMLDivElement>(
  setup: (ctx: MotionContext<T>) => void | (() => void),
  deps: ReadonlyArray<unknown> = [],
) {
  const ref = useRef<T>(null);
  const saved = useRef(setup);
  useEffect(() => {
    saved.current = setup;
  });

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const mm = gsap.matchMedia(root);
    mm.add(
      {
        motion: "(prefers-reduced-motion: no-preference)",
        reduce: "(prefers-reduced-motion: reduce)",
        hover: "(hover: hover) and (pointer: fine)",
      },
      (ctx) => {
        const c = ctx.conditions as { motion: boolean; hover: boolean };
        return saved.current({ root, motion: c.motion, hover: c.hover });
      },
    );
    return () => mm.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return ref;
}

const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribeReduce = (notify: () => void) => {
  const mq = window.matchMedia(REDUCE);
  mq.addEventListener("change", notify);
  return () => mq.removeEventListener("change", notify);
};

/** True when the visitor asked for reduced motion. False on the server. */
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReduce,
    () => window.matchMedia(REDUCE).matches,
    () => false,
  );
}

const FREEZE = "motion:freeze";
const subscribeFreeze = (notify: () => void) => {
  window.addEventListener(FREEZE, notify);
  return () => window.removeEventListener(FREEZE, notify);
};

/**
 * True when a block that draws frame by frame should hold one fixed frame: the visitor asked
 * for reduced motion, or the page was told to freeze. The QA gate freezes the page before a
 * screenshot, so the same page gives the same picture twice:
 *   document.documentElement.setAttribute("data-motion-freeze", "");
 *   window.dispatchEvent(new Event("motion:freeze"));
 */
export function useStill() {
  const reduced = useReducedMotion();
  const frozen = useSyncExternalStore(
    subscribeFreeze,
    () => document.documentElement.hasAttribute("data-motion-freeze"),
    () => false,
  );
  return reduced || frozen;
}
