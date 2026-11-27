"use client";

import { useEffect, useRef, type ReactNode } from "react";

type Props = {
  /** One element: the button or link that makes the sound. */
  children: ReactNode;
  /** Sound file played on click. A path under /public, such as /sounds/ui/click1.ogg. */
  click?: string;
  /** Sound file played when a mouse pointer enters. Never plays on touch. */
  hover?: string;
  /** Loudness from 0 to 1. Keep it low. */
  volume?: number;
  /** Set true to silence it, for a site-wide mute switch. */
  muted?: boolean;
  /** Classes for the wrapper. */
  className?: string;
};

/*
  A short interface sound on click or hover. It animates nothing and adds no package: it plays a small
  audio file with the browser's own player. Nothing loads until the first pointer or key event on the
  wrapper, and nothing ever plays by itself. A file the browser cannot play fails silently.
*/
export function Sound({ children, click, hover, volume = 0.25, muted = false, className = "inline-block" }: Props) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || muted || (!click && !hover)) return;
    const cache = new Map<string, HTMLAudioElement>();
    const get = (src: string) => {
      let a = cache.get(src);
      if (!a) {
        a = new Audio(src);
        a.preload = "auto";
        cache.set(src, a);
      }
      return a;
    };
    const play = (src?: string) => {
      if (!src) return;
      const a = get(src);
      a.volume = Math.min(1, Math.max(0, volume));
      a.currentTime = 0;
      // A browser may refuse (no gesture yet, format not supported). Stay silent.
      a.play().catch(() => {});
    };
    const onClick = () => play(click);
    const onEnter = (e: PointerEvent) => {
      if (e.pointerType === "mouse") play(hover);
    };
    // Fetch the click sound just before it is needed, so the first click is not late.
    const warm = () => {
      if (click) get(click);
    };
    root.addEventListener("click", onClick);
    root.addEventListener("pointerenter", onEnter);
    root.addEventListener("pointerdown", warm, { once: true });
    root.addEventListener("focusin", warm, { once: true });
    return () => {
      root.removeEventListener("click", onClick);
      root.removeEventListener("pointerenter", onEnter);
      root.removeEventListener("pointerdown", warm);
      root.removeEventListener("focusin", warm);
      cache.forEach((a) => a.pause());
      cache.clear();
    };
  }, [click, hover, volume, muted]);

  return (
    <span ref={ref} data-block="Sound" data-final className={className}>
      {children}
    </span>
  );
}
