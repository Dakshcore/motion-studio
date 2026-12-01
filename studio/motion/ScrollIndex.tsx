"use client";

import { useEffect, useState } from "react";

type Props = {
  /** One entry per section: the id of the section's heading or wrapper, and a short label. */
  items: Array<{ id: string; label: string }>;
  /** Accessible name for the rail. */
  label?: string;
  /** How far down the screen a section must reach to count as current, 0 (top) to 1 (bottom). */
  line?: number;
  /** Classes that place the rail. The default pins it to the right edge on wide screens only. */
  className?: string;
};

/*
  A rail for long pages: one tick per section, and the tick of the section being read is
  longer and shows its label. Each tick is a plain link to the section, so it works with no
  JavaScript. The script only marks the current one. The tick grows with a short transform
  transition, and not at all under reduced motion.
  The rail takes the text colour of its own classes, so on a page with dark and light
  sections give it a colour that reads on both.
*/
export function ScrollIndex({
  items,
  label = "On this page",
  line = 0.4,
  className = "fixed top-1/2 right-5 z-30 hidden -translate-y-1/2 lg:block",
}: Props) {
  const [current, setCurrent] = useState(-1);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      const at = window.innerHeight * line;
      let index = -1;
      items.forEach((it, i) => {
        const el = document.getElementById(it.id);
        if (el && el.getBoundingClientRect().top <= at) index = i;
      });
      setCurrent(index);
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [items, line]);

  return (
    <nav data-block="ScrollIndex" aria-label={label} className={className}>
      <ol data-final className="grid justify-items-end">
        {items.map((it, i) => {
          const on = i === current;
          return (
            <li key={it.id}>
              <a
                href={`#${it.id}`}
                aria-current={on ? "location" : undefined}
                className="group flex items-center justify-end gap-3 py-2 font-mono text-[12px] tracking-[0.06em] uppercase"
              >
                <span className={`motion-safe:transition-opacity ${on ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
                  {it.label}
                </span>
                <span
                  aria-hidden="true"
                  className={`block h-px w-8 origin-right bg-current motion-safe:transition-transform motion-safe:duration-300 ${on ? "scale-x-100" : "scale-x-50"}`}
                />
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
