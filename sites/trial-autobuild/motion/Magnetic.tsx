"use client";

import type { ReactNode } from "react";
import { gsap, useMotion } from "./core";

type Props = {
  /** One element: the link or button that should lean toward the pointer. */
  children: ReactNode;
  /** Share of the pointer offset the child follows. */
  strength?: number;
  /** Extra hit area around the child. */
  className?: string;
};

/* The child leans toward the pointer and springs back when it leaves. Pointer devices only. */
export function Magnetic({ children, strength = 0.35, className = "inline-block p-3" }: Props) {
  const ref = useMotion<HTMLSpanElement>(
    ({ root, motion, hover }) => {
      const inner = root.firstElementChild as HTMLElement | null;
      if (!motion || !hover || !inner) return;
      const xTo = gsap.quickTo(inner, "x", { duration: 0.4, ease: "power3" });
      const yTo = gsap.quickTo(inner, "y", { duration: 0.4, ease: "power3" });
      const move = (e: PointerEvent) => {
        const r = root.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * strength);
        yTo((e.clientY - (r.top + r.height / 2)) * strength);
      };
      const leave = () => gsap.to(inner, { x: 0, y: 0, duration: 1, ease: "elastic.out(1, 0.3)", overwrite: true });
      root.addEventListener("pointermove", move);
      root.addEventListener("pointerleave", leave);
      return () => {
        root.removeEventListener("pointermove", move);
        root.removeEventListener("pointerleave", leave);
      };
    },
    [strength],
  );

  return (
    <span ref={ref} data-block="Magnetic" data-final className={className}>
      {children}
    </span>
  );
}
