"use client";

import type { ReactNode } from "react";
import { gsap, useMotion } from "./core";

type Props = {
  children: ReactNode;
  /** Largest tilt in degrees. */
  max?: number;
  className?: string;
};

/* A card that tilts toward the pointer in 3D and settles flat when it leaves. Pointer devices only. */
export function Tilt({ children, max = 10, className }: Props) {
  const ref = useMotion<HTMLDivElement>(
    ({ root, motion, hover }) => {
      const inner = root.firstElementChild as HTMLElement | null;
      if (!motion || !hover || !inner) return;
      gsap.set(inner, { transformPerspective: 900 });
      const rx = gsap.quickTo(inner, "rotationX", { duration: 0.5, ease: "power3" });
      const ry = gsap.quickTo(inner, "rotationY", { duration: 0.5, ease: "power3" });
      const move = (e: PointerEvent) => {
        const r = root.getBoundingClientRect();
        ry(((e.clientX - r.left) / r.width - 0.5) * 2 * max);
        rx(-((e.clientY - r.top) / r.height - 0.5) * 2 * max);
      };
      const leave = () => {
        rx(0);
        ry(0);
      };
      root.addEventListener("pointermove", move);
      root.addEventListener("pointerleave", leave);
      return () => {
        root.removeEventListener("pointermove", move);
        root.removeEventListener("pointerleave", leave);
      };
    },
    [max],
  );

  return (
    <div ref={ref} data-block="Tilt" data-final className={className}>
      {children}
    </div>
  );
}
