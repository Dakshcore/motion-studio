"use client";

import type { ElementType } from "react";
import { gsap, ScrollTrigger, useMotion, useStill } from "./core";

type Props = {
  /** The final text. Plain text only, and short: a line of a board, not a paragraph. */
  text: string;
  as?: ElementType;
  /** The characters a cell flips through before it lands. */
  chars?: string;
  /** How many characters each cell shows before the final one. */
  flips?: number;
  /** Seconds for one flip. */
  flipDuration?: number;
  /** Seconds between one cell starting and the next. */
  stagger?: number;
  /** "scroll" plays when it enters the viewport, "load" at once. */
  trigger?: "scroll" | "load";
  className?: string;
  /** Classes for each cell, for example a border and padding to make tiles. */
  cellClassName?: string;
};

const BOARD = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/*
  Text on a split-flap board: each character flips through a few others and lands on its own,
  left to right. The server markup is the final text. Each cell keeps the width of its final
  character while it flips, so the line does not move. Best in a monospace or wide face.
  Screen readers get the final text from a hidden copy, never the flipping letters.
*/
export function SplitFlap({
  text,
  as: Tag = "span",
  chars = BOARD,
  flips = 6,
  flipDuration = 0.09,
  stagger = 0.05,
  trigger = "scroll",
  className,
  cellClassName = "",
}: Props) {
  // True under reduced motion and while the QA gate holds the page still.
  const still = useStill();
  const words = text.split(" ");

  const ref = useMotion<HTMLElement>(
    ({ root, motion }) => {
      if (!motion || still) return;
      const cells = Array.from(root.querySelectorAll<HTMLElement>("[data-cell]"));
      const pool = Array.from(chars);
      if (!cells.length || !pool.length) return;
      const finals = cells.map((c) => c.textContent ?? "");
      let tl: gsap.core.Timeline | null = null;

      const settle = () => {
        cells.forEach((cell, i) => {
          if (cell.firstChild) cell.firstChild.nodeValue = finals[i];
          cell.style.width = "";
        });
        gsap.set(cells, { clearProps: "transform" });
      };

      const play = () => {
        // Hold each cell at the width of its final character.
        const widths = cells.map((c) => c.getBoundingClientRect().width);
        cells.forEach((c, i) => (c.style.width = `${widths[i]}px`));

        tl = gsap.timeline({ onComplete: settle });
        cells.forEach((cell, i) => {
          const node = cell.firstChild;
          if (!node) return;
          // A fixed walk through the characters, so the same text flips the same way each time.
          const first = (i * 7) % pool.length;
          const seq = Array.from({ length: Math.max(flips, 1) }, (_, k) => pool[(first + k) % pool.length]);
          seq.push(finals[i]);
          node.nodeValue = seq[0];

          const one = gsap.timeline();
          for (let k = 1; k < seq.length; k++) {
            one
              .to(cell, { rotationX: -90, transformPerspective: 400, duration: flipDuration / 2, ease: "power1.in" })
              .call(() => {
                node.nodeValue = seq[k];
              })
              .fromTo(cell, { rotationX: 90 }, { rotationX: 0, transformPerspective: 400, duration: flipDuration / 2, ease: "power1.out" });
          }
          tl!.add(one, i * stagger);
        });
      };

      if (trigger === "load") play();
      else ScrollTrigger.create({ trigger: root, start: "top 90%", once: true, onEnter: play });

      return () => {
        tl?.kill();
        settle();
      };
    },
    [text, chars, flips, flipDuration, stagger, trigger, still],
  );

  return (
    <Tag ref={ref} data-block="SplitFlap" data-final className={className}>
      <span aria-hidden="true">
        {words.map((word, w) => (
          <span key={w}>
            {w > 0 ? " " : null}
            <span className="inline-block whitespace-nowrap">
              {Array.from(word).map((ch, c) => (
                <span key={c} data-cell className={`inline-block text-center ${cellClassName}`}>
                  {ch}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
      <span className="sr-only">{text}</span>
    </Tag>
  );
}
