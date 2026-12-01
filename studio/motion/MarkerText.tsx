"use client";

import type { ReactNode } from "react";
import { gsap, ScrollTrigger, useMotion } from "./core";

type Kind = "underline" | "circle" | "highlight";

type Props = {
  /** The word or short phrase that gets the mark. */
  children: ReactNode;
  /** underline: a line under the words. circle: a loop round them. highlight: a band behind them. */
  kind?: Kind;
  /** Any CSS colour. */
  color?: string;
  /** Line thickness in pixels, for underline and circle. */
  strokeWidth?: number;
  /** "scroll" draws when it enters the viewport, "load" at once. */
  trigger?: "scroll" | "load";
  /** Seconds the mark takes to draw. */
  duration?: number;
  /** Seconds before it starts. */
  delay?: number;
  className?: string;
};

/* The mark's path for a box of w by h. The server draws it in a 100 by 100 box that is
   stretched over the words. The draw-in uses the box's real size in pixels. */
function markPath(kind: Kind, w: number, h: number) {
  const n = (v: number) => Math.round(v * 100) / 100;
  if (kind === "underline") {
    return `M 0 ${n(h * 0.6)} C ${n(w * 0.28)} ${n(h * 0.15)}, ${n(w * 0.62)} ${n(h * 0.95)}, ${w} ${n(h * 0.4)}`;
  }
  // A loop that starts upper left, goes once round and ends a little inside where it began.
  const rx = w * 0.48;
  const ry = h * 0.44;
  return `M ${n(w * 0.12)} ${n(h * 0.2)} A ${n(rx)} ${n(ry)} 0 1 1 ${n(w * 0.06)} ${n(h * 0.62)} A ${n(rx)} ${n(ry)} 0 0 1 ${n(w * 0.3)} ${n(h * 0.1)}`;
}

/*
  A hand-drawn mark on a word: an underline, a loop round it or a highlighter band behind it.
  The server markup is the finished mark. With motion on it draws in once. The line is drawn
  with DrawSVG, which needs a path that is not stretched, so for the length of the draw the
  path is rewritten in real pixels and put back afterwards. The band grows with scaleX.
  The mark is decoration: screen readers get the words only.
*/
export function MarkerText({
  children,
  kind = "underline",
  color = "var(--accent, currentColor)",
  strokeWidth = 2,
  trigger = "scroll",
  duration = 0.7,
  delay = 0,
  className = "",
}: Props) {
  const ref = useMotion<HTMLSpanElement>(
    ({ root, motion }) => {
      if (!motion) return;
      const mark = root.querySelector<SVGSVGElement | HTMLElement>("[data-mark]");
      if (!mark) return;

      if (kind === "highlight") {
        gsap.set(mark, { scaleX: 0 });
        const play = () => gsap.to(mark, { scaleX: 1, duration, delay, ease: "power2.out" });
        if (trigger === "load") play();
        else ScrollTrigger.create({ trigger: root, start: "top 85%", once: true, onEnter: play });
        return;
      }

      const svg = mark as SVGSVGElement;
      const path = svg.querySelector("path");
      if (!path) return;
      const restore = () => {
        svg.setAttribute("viewBox", "0 0 100 100");
        path.setAttribute("d", markPath(kind, 100, 100));
        path.setAttribute("vector-effect", "non-scaling-stroke");
        gsap.set(path, { clearProps: "all" });
      };
      gsap.set(svg, { autoAlpha: 0 });
      const play = () => {
        const box = svg.getBoundingClientRect();
        if (box.width < 1 || box.height < 1) {
          gsap.set(svg, { autoAlpha: 1 });
          return;
        }
        svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
        path.setAttribute("d", markPath(kind, box.width, box.height));
        path.removeAttribute("vector-effect");
        gsap.set(svg, { autoAlpha: 1 });
        gsap.fromTo(path, { drawSVG: "0%" }, { drawSVG: "100%", duration, delay, ease: "power2.inOut", onComplete: restore });
      };
      if (trigger === "load") play();
      else ScrollTrigger.create({ trigger: root, start: "top 85%", once: true, onEnter: play });
      return restore;
    },
    [kind, trigger, duration, delay],
  );

  return (
    <span ref={ref} data-block="MarkerText" data-final className={`relative isolate inline-block ${className}`}>
      {children}
      {kind === "highlight" ? (
        <span
          data-mark
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-[0.12em] top-[12%] bottom-[6%] -z-10 origin-left"
          style={{ background: color }}
        />
      ) : (
        <svg
          data-mark
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className={`pointer-events-none absolute overflow-visible ${
            kind === "underline" ? "inset-x-0 -bottom-[0.18em] h-[0.34em] w-full" : "-inset-x-[0.3em] -inset-y-[0.26em] h-[calc(100%+0.52em)] w-[calc(100%+0.6em)]"
          }`}
        >
          <path
            d={markPath(kind, 100, 100)}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </span>
  );
}
