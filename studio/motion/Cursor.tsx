"use client";

import { gsap, useMotion } from "./core";

type Props = {
  /** Look of the pointer: a filled dot, an outlined ring, or a large soft light. */
  variant?: "dot" | "ring" | "spotlight";
  /** Any CSS colour. */
  color?: string;
  /** Width of the dot or ring in px. The spotlight is ten times this. */
  size?: number;
  /** Hide the system pointer while the block is active. */
  hideNative?: boolean;
  /** Extra classes for the cursor element. */
  className?: string;
};

const HOT = "a, button, [data-cursor]";

/* A custom pointer. Hidden on the server, on touch and under reduced motion. Mount it once per page. */
export function Cursor({ variant = "ring", color = "currentColor", size = 28, hideNative = false, className = "" }: Props) {
  const spot = variant === "spotlight";
  const d = spot ? size * 10 : size;

  const ref = useMotion<HTMLDivElement>(
    ({ root, motion, hover }) => {
      if (!motion || !hover) return;
      const label = root.firstElementChild as HTMLElement;
      const shown = spot ? 0.22 : 1;
      let seen = false;

      // Hide the system pointer only while this block is active.
      let style: HTMLStyleElement | null = null;
      if (hideNative) {
        style = document.createElement("style");
        style.textContent = "*, *::before, *::after { cursor: none !important; }";
        document.head.appendChild(style);
      }

      gsap.set(root, { xPercent: -50, yPercent: -50 });
      const xTo = gsap.quickTo(root, "x", { duration: spot ? 0.6 : 0.3, ease: "power3" });
      const yTo = gsap.quickTo(root, "y", { duration: spot ? 0.6 : 0.3, ease: "power3" });

      const grow = (s: number, text: string) => {
        label.textContent = text;
        gsap.to(root, { scale: s, duration: 0.3, ease: "power3.out", overwrite: "auto" });
        gsap.set(label, { scale: 1 / s });
      };

      const move = (e: PointerEvent) => {
        if (!seen) {
          seen = true;
          gsap.set(root, { x: e.clientX, y: e.clientY });
        }
        xTo(e.clientX);
        yTo(e.clientY);
        gsap.to(root, { opacity: shown, duration: 0.25, overwrite: "auto" });
        if (spot) return;
        const hot = (e.target as Element | null)?.closest?.(HOT) as HTMLElement | null;
        const text = hot?.dataset.cursor ?? "";
        grow(text ? 3 : hot ? 1.8 : 1, text);
      };
      const out = (e: MouseEvent) => {
        if (e.relatedTarget) return;
        gsap.to(root, { opacity: 0, duration: 0.25, overwrite: "auto" });
      };

      document.addEventListener("pointermove", move);
      document.documentElement.addEventListener("mouseleave", out);
      return () => {
        document.removeEventListener("pointermove", move);
        document.documentElement.removeEventListener("mouseleave", out);
        style?.remove();
      };
    },
    [variant, size, hideNative],
  );

  const look =
    variant === "dot"
      ? { background: color }
      : variant === "ring"
        ? { border: `1.5px solid ${color}` }
        : { background: `radial-gradient(circle, ${color} 0%, transparent 65%)` };

  return (
    <div
      ref={ref}
      data-block="Cursor"
      data-final
      aria-hidden
      className={`pointer-events-none fixed top-0 left-0 z-[9999] flex items-center justify-center rounded-full text-center font-mono text-[10px] leading-none ${className}`}
      style={{ width: d, height: d, opacity: 0, color, ...look }}
    >
      <span />
    </div>
  );
}
