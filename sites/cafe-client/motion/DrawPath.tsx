"use client";

import { gsap, useMotion } from "./core";

type Props = {
  /** SVG path data. */
  d: string;
  /** The viewBox the path was drawn in. */
  viewBox: string;
  /** Show a dot that rides the tip of the line. */
  dot?: boolean;
  stroke?: string;
  ghost?: string;
  accent?: string;
  strokeWidth?: number;
  className?: string;
};

/*
  A line that draws itself as it crosses the viewport, tied to scroll with no easing.
  Decorative, so it is hidden from screen readers.
*/
export function DrawPath({
  d,
  viewBox,
  dot = true,
  stroke = "currentColor",
  ghost = "color-mix(in srgb, currentColor 18%, transparent)",
  accent = "var(--accent, currentColor)",
  strokeWidth = 2,
  className,
}: Props) {
  const ref = useMotion<HTMLDivElement>(({ root, motion }) => {
    if (!motion) return;
    const path = root.querySelector<SVGPathElement>("[data-line]");
    const tip = root.querySelector<SVGCircleElement>("[data-tip]");
    if (!path) return;
    const tl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: { trigger: root, start: "top 80%", end: "bottom 35%", scrub: true },
    });
    tl.fromTo(path, { drawSVG: "0%" }, { drawSVG: "100%" }, 0);
    if (tip) tl.to(tip, { motionPath: { path, align: path, alignOrigin: [0.5, 0.5] } }, 0);
  });

  return (
    <div ref={ref} data-block="DrawPath" className={className} aria-hidden="true">
      <svg viewBox={viewBox} className="block w-full overflow-visible">
        <path d={d} fill="none" stroke={ghost} strokeWidth={strokeWidth} />
        <path data-line d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} />
        {dot && <circle data-tip r={strokeWidth * 4} fill={accent} />}
      </svg>
    </div>
  );
}
