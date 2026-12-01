"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { gsap, useMotion } from "./core";

export type LightboxItem = {
  /** The picture shown in the grid. */
  src: string;
  /** What the picture shows. Required: it is also the name of the button that opens it. */
  alt: string;
  width: number;
  height: number;
  /** A larger file for the full view. Without it the grid picture is used. */
  full?: string;
  /** A line shown under the full view. */
  caption?: string;
};

type Props = {
  /** The pictures. Only ones the client supplied. */
  items: LightboxItem[];
  /** Accessible name for the full view, for example "Photos of the cafe". */
  label: string;
  /** Classes for the grid: columns and gaps. */
  gridClassName?: string;
  /** Classes for each grid picture: its shape. */
  thumbClassName?: string;
  className?: string;
};

/*
  A grid of pictures. A click opens one in a full view with previous, next and close. The
  full view is the browser's own <dialog>, so focus is kept inside it, Escape closes it and
  focus goes back to the picture that opened it. Left and right arrow keys step through.
  The only motion is a short fade as a picture opens, and none under reduced motion.
*/
export function LightboxGrid({
  items,
  label,
  gridClassName = "grid grid-cols-2 gap-3 md:grid-cols-3",
  thumbClassName = "aspect-[4/5]",
  className = "",
}: Props) {
  const count = items.length;
  const [open, setOpen] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const figureRef = useRef<HTMLElement>(null);
  const allowed = useRef(false);

  const root = useMotion<HTMLDivElement>(({ motion }) => {
    allowed.current = motion;
  });

  // Open the dialog when a picture is picked, and fade the picture in.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (open === null || !dialog) return;
    if (!dialog.open) dialog.showModal();
    const figure = figureRef.current;
    if (!allowed.current || !figure) return;
    const tween = gsap.fromTo(figure, { opacity: 0, scale: 0.98 }, { opacity: 1, scale: 1, duration: 0.3, ease: "power2.out" });
    return () => {
      tween.kill();
      gsap.set(figure, { clearProps: "opacity,transform" });
    };
  }, [open]);

  // While the full view is open the page behind must not scroll.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (open === null || !dialog) return;
    const stop = (e: Event) => e.preventDefault();
    dialog.addEventListener("wheel", stop, { passive: false });
    dialog.addEventListener("touchmove", stop, { passive: false });
    return () => {
      dialog.removeEventListener("wheel", stop);
      dialog.removeEventListener("touchmove", stop);
    };
  }, [open]);

  const step = (by: number) => setOpen((i) => (i === null ? i : (i + by + count) % count));
  const close = () => dialogRef.current?.close();

  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      step(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      step(-1);
    }
  };
  // A click on the dark surround, not on the picture or a button, closes the view.
  const onClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) close();
  };

  const item = open === null ? null : items[open];
  const btn = "flex h-11 w-11 items-center justify-center border border-current";

  return (
    <div ref={root} data-block="LightboxGrid" className={className}>
      <ul role="list" data-final className={gridClassName}>
        {items.map((it, i) => (
          <li key={it.src}>
            <button type="button" aria-haspopup="dialog" onClick={() => setOpen(i)} className={`group block w-full overflow-hidden ${thumbClassName}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- the size and the file are the client's own */}
              <img
                src={it.src}
                alt={it.alt}
                width={it.width}
                height={it.height}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]"
              />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        aria-label={label}
        data-lenis-prevent
        onClose={() => setOpen(null)}
        onKeyDown={onKeyDown}
        onClick={onClick}
        className="m-0 h-full max-h-none w-full max-w-none flex-col gap-4 bg-ink p-5 text-ground backdrop:bg-transparent open:flex md:p-8"
      >
        {item && open !== null ? (
          <>
            <div className="flex items-center justify-between">
              <p className="font-mono text-[13px]" aria-live="polite">
                {open + 1} / {count}
              </p>
              <button type="button" className={btn} aria-label="Close" onClick={close}>
                <span aria-hidden="true">&times;</span>
              </button>
            </div>
            <figure ref={figureRef} className="pointer-events-none flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- the size and the file are the client's own */}
              <img
                key={item.full ?? item.src}
                src={item.full ?? item.src}
                alt={item.alt}
                className="pointer-events-auto min-h-0 max-w-full flex-1 object-contain"
              />
              {item.caption ? <figcaption className="pointer-events-auto text-center text-[15px]">{item.caption}</figcaption> : null}
            </figure>
            {count > 1 ? (
              <div className="flex justify-center gap-3">
                <button type="button" className={btn} aria-label="Previous picture" onClick={() => step(-1)}>
                  <span aria-hidden="true">&larr;</span>
                </button>
                <button type="button" className={btn} aria-label="Next picture" onClick={() => step(1)}>
                  <span aria-hidden="true">&rarr;</span>
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </dialog>
    </div>
  );
}
