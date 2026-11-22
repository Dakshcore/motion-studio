"use client";

import { gsap, useMotion } from "./core";

type Props = {
  /** Two or more SVG path "d" strings, all drawn in the same viewBox. */
  shapes: string[];
  viewBox?: string;
  /** "scrub" ties the change to scroll through the element. "loop" cycles on its own. */
  mode?: "scrub" | "loop";
  /** Seconds per shape in loop mode. */
  duration?: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  /** Describe the picture if it carries meaning. Leave empty for decoration. */
  label?: string;
  className?: string;
};

/*
  One SVG shape that turns into the next (GSAP MorphSVGPlugin). Give it a logo mark and
  two or three related outlines. The first shape is what renders on the server and under
  reduced motion.
*/
export function MorphShape({
  shapes,
  viewBox = "0 0 100 100",
  mode = "scrub",
  duration = 1.4,
  fill = "currentColor",
  stroke = "none",
  strokeWidth = 1,
  label,
  className,
}: Props) {
  const key = shapes.join("|");
  const ref = useMotion<HTMLDivElement>(
    ({ root, motion }) => {
      if (!motion || shapes.length < 2) return;
      const path = root.querySelector("path");
      if (!path) return;
      const scrub = mode === "scrub";
      const tl = gsap.timeline({
        repeat: scrub ? 0 : -1,
        scrollTrigger: scrub ? { trigger: root, start: "top 80%", end: "bottom 20%", scrub: 0.6 } : undefined,
      });
      // Loop mode also goes back to the first shape, so the cycle has no jump.
      const order = scrub ? shapes.slice(1) : [...shapes.slice(1), shapes[0]];
      for (const shape of order) {
        tl.to(path, { morphSVG: { shape, type: "rotational" }, duration: scrub ? 1 : duration, ease: scrub ? "none" : "expo.inOut" }, scrub ? ">" : ">0.4");
      }
    },
    [key, mode, duration],
  );

  return (
    <div ref={ref} data-block="MorphShape" className={className}>
      <svg
        viewBox={viewBox}
        className="block h-full w-full overflow-visible"
        role={label ? "img" : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        <path d={shapes[0]} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
      </svg>
    </div>
  );
}
