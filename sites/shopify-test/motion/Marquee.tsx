"use client";

import type { ReactNode } from "react";
import { gsap, useMotion, useStill } from "./core";

type Props = {
  /** The items in the row: logos or words. Each child is one item. */
  children: ReactNode;
  /** Speed in pixels per second. */
  speed?: number;
  /** Which way the row travels. */
  direction?: "left" | "right";
  /** Space between items, any CSS length. */
  gap?: string;
  /** Slow to a stop while the pointer is over the row. */
  pauseOnHover?: boolean;
  /** Extra classes for the outer box, for example a text size. */
  className?: string;
};

/*
  A row that loops sideways for ever. The server markup is one copy that wraps, which is also
  what reduced motion shows. With motion on, the row is cloned to fill twice the width and
  slid with an endless x tween. It stops off screen and rebuilds when the width changes.
*/
export function Marquee({ children, speed = 60, direction = "left", gap = "3rem", pauseOnHover = true, className = "" }: Props) {
  // True under reduced motion and while the QA gate holds the page still.
  const still = useStill();

  const ref = useMotion<HTMLDivElement>(
    ({ root, motion, hover }) => {
      const track = root.firstElementChild as HTMLElement | null;
      if (!motion || still || !track) return;

      const originals = Array.from(track.children) as HTMLElement[];
      if (!originals.length) return;

      let tween: gsap.core.Tween | null = null;
      let clones: HTMLElement[] = [];
      let visible = true;
      let width = 0;

      const clear = () => {
        tween?.kill();
        tween = null;
        clones.forEach((c) => c.remove());
        clones = [];
        gsap.set(track, { clearProps: "transform" });
      };

      const build = () => {
        clear();
        width = root.clientWidth;
        track.style.flexWrap = "nowrap";
        track.style.width = "max-content";
        originals.forEach((el) => (el.style.flexShrink = "0"));

        // One loop is the distance from the first item to where the first clone starts.
        const gapPx = parseFloat(getComputedStyle(track).columnGap) || 0;
        const first = originals[0].getBoundingClientRect();
        const last = originals[originals.length - 1].getBoundingClientRect();
        const loop = last.right - first.left + gapPx;
        if (loop <= 0 || width <= 0) return;

        const copies = Math.max(2, Math.ceil((width * 2) / loop));
        for (let i = 1; i < copies; i++) {
          originals.forEach((el) => {
            const clone = el.cloneNode(true) as HTMLElement;
            clone.setAttribute("aria-hidden", "true");
            // A copy must not be reachable with the Tab key.
            clone.setAttribute("inert", "");
            clone.removeAttribute("id");
            clone.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
            track.appendChild(clone);
            clones.push(clone);
          });
        }

        const left = direction === "left";
        tween = gsap.fromTo(
          track,
          { x: left ? 0 : -loop },
          { x: left ? -loop : 0, duration: loop / Math.max(speed, 1), ease: "none", repeat: -1 },
        );
        tween.paused(!visible);
      };

      build();

      // Stop work while the row is off screen.
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        tween?.paused(!visible);
      });
      io.observe(root);

      // Rebuild when the width changes, once per frame at most.
      let raf = 0;
      const ro = new ResizeObserver(() => {
        if (root.clientWidth === width) return;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(build);
      });
      ro.observe(root);

      // Web fonts change item widths after the first measure.
      let alive = true;
      document.fonts?.ready.then(() => alive && build());

      const slow = () => tween && gsap.to(tween, { timeScale: 0, duration: 0.4, ease: "power2.out", overwrite: true });
      const resume = () => tween && gsap.to(tween, { timeScale: 1, duration: 0.4, ease: "power2.out", overwrite: true });
      const canPause = pauseOnHover && hover;
      if (canPause) {
        root.addEventListener("pointerenter", slow);
        root.addEventListener("pointerleave", resume);
      }

      return () => {
        alive = false;
        cancelAnimationFrame(raf);
        io.disconnect();
        ro.disconnect();
        if (canPause) {
          root.removeEventListener("pointerenter", slow);
          root.removeEventListener("pointerleave", resume);
        }
        clear();
        track.style.flexWrap = "";
        track.style.width = "";
        originals.forEach((el) => (el.style.flexShrink = ""));
      };
    },
    [speed, direction, gap, pauseOnHover, still],
  );

  return (
    <div ref={ref} data-block="Marquee" data-final className={`overflow-hidden ${className}`}>
      <div className="flex flex-wrap items-center" style={{ gap }}>
        {children}
      </div>
    </div>
  );
}
