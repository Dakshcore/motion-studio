"use client";

import { gsap, useMotion, useStill } from "./core";

type Props = {
  /** The number it ends on. */
  value: number;
  /** The number it starts from. */
  from?: number;
  /** Digits after the decimal point. */
  decimals?: number;
  /** Text before the number, for example "$". */
  prefix?: string;
  /** Text after the number, for example "%" or "k". */
  suffix?: string;
  /** Seconds the count takes. */
  duration?: number;
  /** Locale for digit grouping and the decimal mark. */
  locale?: string;
  /** Extra classes, for example a text size. */
  className?: string;
};

/*
  A number that counts up once, when it scrolls into view. The server markup is the final
  value. Screen readers get the final value from aria-label, never the moving digits.
*/
export function CountUp({ value, from = 0, decimals = 0, prefix = "", suffix = "", duration = 1.6, locale = "en-US", className = "" }: Props) {
  // True under reduced motion and while the QA gate holds the page still.
  const still = useStill();
  const fmt = new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const text = (n: number) => `${prefix}${fmt.format(n)}${suffix}`;
  const final = text(value);

  const ref = useMotion<HTMLSpanElement>(
    ({ root, motion }) => {
      const node = root.firstChild?.firstChild;
      if (!motion || still || !node) return;

      const write = (n: number) => {
        node.nodeValue = text(n);
      };
      // Keep the width of the final value so nothing around it shifts.
      root.style.minWidth = `${root.getBoundingClientRect().width}px`;
      write(from);

      let tween: gsap.core.Tween | null = null;
      const io = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const proxy = { n: from };
        tween = gsap.to(proxy, {
          n: value,
          duration,
          ease: "power2.out",
          onUpdate: () => write(proxy.n),
          onComplete: () => {
            node.nodeValue = final;
          },
        });
      });
      io.observe(root);

      return () => {
        io.disconnect();
        tween?.kill();
        node.nodeValue = final;
        root.style.minWidth = "";
      };
    },
    [value, from, decimals, prefix, suffix, duration, locale, still],
  );

  return (
    <span ref={ref} data-block="CountUp" data-final className={`inline-block tabular-nums ${className}`}>
      <span aria-hidden="true">{final}</span>
      {/* Screen readers get the final number once, never the counting. */}
      <span className="sr-only">{final}</span>
    </span>
  );
}
