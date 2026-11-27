"use client";

import type { ReactNode } from "react";
import { gsap, useMotion } from "./core";

type Props = {
  /** Picture sources, shown in turn along the pointer path. */
  images: string[];
  /** The section content. It stays on top and is the final state. */
  children: ReactNode;
  /** Width of each picture in px. */
  size?: number;
  /** Pointer travel in px between two pictures. */
  every?: number;
  /** Seconds a picture stays before it is gone. */
  life?: number;
  /** Classes for the wrapper. */
  className?: string;
};

const POOL = 10;

/* Pictures appear along the pointer path and fade away. Pointer devices only. */
export function ImageTrail({ images, children, size = 180, every = 90, life = 0.9, className = "" }: Props) {
  const ref = useMotion<HTMLDivElement>(
    ({ root, motion, hover }) => {
      if (!motion || !hover || !images.length) return;
      const pool = Array.from(root.querySelectorAll<HTMLImageElement>("[data-trail-img]"));
      let last: { x: number; y: number } | null = null;
      let dist = 0;
      let n = 0;
      let z = 1;

      const drop = (x: number, y: number) => {
        const img = pool[n % pool.length];
        const src = images[n % images.length];
        n++;
        // Source is set only now, so nothing loads before the first move.
        if (img.getAttribute("src") !== src) img.setAttribute("src", src);
        gsap.killTweensOf(img);
        gsap.set(img, { x, y, xPercent: -50, yPercent: -50, rotation: gsap.utils.random(-8, 8), zIndex: z++ });
        gsap
          .timeline()
          .fromTo(img, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: life * 0.3, ease: "power3.out" })
          .to(img, { opacity: 0, scale: 0.9, duration: life * 0.7, ease: "power2.in" });
      };

      const move = (e: PointerEvent) => {
        const r = root.getBoundingClientRect();
        const p = { x: e.clientX - r.left, y: e.clientY - r.top };
        if (last) dist += Math.hypot(p.x - last.x, p.y - last.y);
        else dist = every;
        last = p;
        if (dist >= every) {
          dist = 0;
          drop(p.x, p.y);
        }
      };
      const leave = () => {
        last = null;
      };

      root.addEventListener("pointermove", move);
      root.addEventListener("pointerleave", leave);
      return () => {
        root.removeEventListener("pointermove", move);
        root.removeEventListener("pointerleave", leave);
      };
    },
    [images, every, life],
  );

  return (
    <div ref={ref} data-block="ImageTrail" data-final className={`relative overflow-hidden ${className}`}>
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
        {Array.from({ length: images.length ? POOL : 0 }, (_, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- pooled decoration, src is set on first use
          <img
            key={i}
            data-trail-img
            alt=""
            aria-hidden
            className="pointer-events-none absolute top-0 left-0 object-cover opacity-0"
            style={{ width: size, aspectRatio: "4 / 5" }}
          />
        ))}
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
