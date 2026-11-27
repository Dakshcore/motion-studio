"use client";

import {
  Children,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useMotion } from "./core";

type Props = {
  /** The slides. Each direct child is one slide. */
  children: ReactNode;
  /** Accessible name for the whole carousel. */
  label: string;
  /** Classes that set the width of each slide. */
  slideClassName?: string;
  /** CSS length between slides. */
  gap?: string;
  /** Show the previous and next buttons and the position readout. */
  controls?: boolean;
  className?: string;
};

/*
  A sideways slider with no library. The track is a native scroll box with scroll-snap, so
  touch and trackpad work on their own. This adds buttons, mouse drag, arrow keys and a
  position readout. It has no tween: useMotion only tells it whether smooth scrolling is allowed.
*/
export function Carousel({
  children,
  label,
  slideClassName = "w-[80%] md:w-[40%]",
  gap = "1rem",
  controls = true,
  className = "",
}: Props) {
  const slides = Children.toArray(children);
  const count = slides.length;
  const trackRef = useRef<HTMLDivElement>(null);
  const smooth = useRef(false);
  const drag = useRef({ on: false, moved: false, x: 0, left: 0 });
  const [pos, setPos] = useState({ index: 0, prev: false, next: count > 1 });

  const root = useMotion<HTMLDivElement>(({ motion }) => {
    smooth.current = motion;
  });

  // Read the scroll position and work out the current slide and the end stops.
  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const max = track.scrollWidth - track.clientWidth;
    const atStart = track.scrollLeft <= 1;
    const atEnd = track.scrollLeft >= max - 1;
    let index = 0;
    if (atEnd && count > 0) {
      index = count - 1;
    } else {
      let best = Infinity;
      Array.from(track.children).forEach((el, i) => {
        const d = Math.abs((el as HTMLElement).offsetLeft - track.scrollLeft);
        if (d < best) {
          best = d;
          index = i;
        }
      });
    }
    setPos((p) => (p.index === index && p.prev === !atStart && p.next === !atEnd ? p : { index, prev: !atStart, next: !atEnd }));
  }, [count]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    // Fires once on observe, so the first reading is made here.
    const ro = new ResizeObserver(onScroll);
    ro.observe(track);
    return () => {
      cancelAnimationFrame(frame);
      track.removeEventListener("scroll", onScroll);
      ro.disconnect();
    };
  }, [measure]);

  const goTo = (i: number) => {
    const track = trackRef.current;
    const slide = track?.children[Math.max(0, Math.min(count - 1, i))] as HTMLElement | undefined;
    if (!track || !slide) return;
    track.scrollTo({ left: slide.offsetLeft, behavior: smooth.current ? "smooth" : "auto" });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      goTo(pos.index + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      goTo(pos.index - 1);
    }
  };

  // Mouse drag. Touch and pen use the native scroll.
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const d = drag.current;
    d.on = true;
    d.moved = false;
    d.x = e.clientX;
    d.left = e.currentTarget.scrollLeft;
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.on) return;
    const track = e.currentTarget;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 5) {
      d.moved = true;
      track.setPointerCapture(e.pointerId);
      track.style.scrollSnapType = "none";
      track.style.cursor = "grabbing";
    }
    if (d.moved) track.scrollLeft = d.left - dx;
  };
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.on) return;
    d.on = false;
    const track = e.currentTarget;
    track.style.scrollSnapType = "";
    track.style.cursor = "";
    // The click that ends a drag comes right after this. If the mouse was let go outside the
    // track there is none, so forget the drag shortly after, or the next real click is lost.
    if (d.moved) window.setTimeout(() => (d.moved = false), 50);
  };
  // A drag ends in a click on whatever is under the pointer. Swallow it.
  const onClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (drag.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      drag.current.moved = false;
    }
  };

  const btn =
    "flex h-11 w-11 items-center justify-center border border-line text-ink transition-opacity disabled:cursor-not-allowed disabled:opacity-30";

  return (
    <div ref={root} data-block="Carousel" data-final role="region" aria-roledescription="carousel" aria-label={label} className={className}>
      <div
        ref={trackRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
        className="relative flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:cursor-grab"
        style={{ gap }}
      >
        {slides.map((slide, i) => (
          <div
            key={i}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            className={`shrink-0 snap-start ${slideClassName}`}
          >
            {slide}
          </div>
        ))}
      </div>
      {controls && (
        <div className="mt-4 flex items-center gap-3">
          <button type="button" className={btn} aria-label="Previous slide" disabled={!pos.prev} onClick={() => goTo(pos.index - 1)}>
            <span aria-hidden="true">&larr;</span>
          </button>
          <button type="button" className={btn} aria-label="Next slide" disabled={!pos.next} onClick={() => goTo(pos.index + 1)}>
            <span aria-hidden="true">&rarr;</span>
          </button>
          <p className="label ml-2" aria-live="polite">
            {Math.min(pos.index + 1, count)} / {count}
          </p>
        </div>
      )}
    </div>
  );
}
