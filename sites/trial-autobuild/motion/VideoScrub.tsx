"use client";

import { useRef, type ReactNode } from "react";
import { ScrollTrigger, useMotion, useReducedMotion } from "./core";

type Props = {
  /** MP4 file encoded with every frame as a keyframe (see the spec below). */
  src: string;
  /** Still image shown before the video loads, and instead of it under reduced motion. */
  poster: string;
  /** How long the video is held on screen, in screen heights. */
  length?: number;
  /** HTML overlay. Reads scroll progress 0 to 1 from the CSS variable --p. */
  children?: ReactNode;
  className?: string;
};

/*
  A video that the scroll plays. Scrolling down moves it forward, scrolling up moves it back.
  The section is held on screen for `length` screen heights while that happens.

  The video never plays on its own. Scroll progress is turned into a time in the clip. A new
  seek is only sent when the last one has finished, so fast scrolling does not queue up work.
  Under reduced motion nothing is held and the poster is shown.

  Video spec: 4 to 8 seconds, no sound, 1280x720 is enough, and every frame must be a keyframe
  or scrubbing backwards will stutter. With ffmpeg:
    ffmpeg -i in.mp4 -an -vf scale=1280:-2 -c:v libx264 -crf 24 -g 1 -movflags +faststart out.mp4
*/
export function VideoScrub({ src, poster, length = 3, children, className = "" }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();

  const ref = useMotion<HTMLElement>(({ root, motion }) => {
    if (!motion) return;
    const v = video.current;
    if (!v) return;

    let progress = 0;
    const seek = () => {
      if (!v.duration || v.seeking) return;
      // Stop just short of the end. Some browsers show a blank frame at exactly `duration`.
      const t = progress * (v.duration - 0.05);
      if (Math.abs(v.currentTime - t) > 0.01) v.currentTime = t;
    };

    v.addEventListener("loadedmetadata", seek);
    v.addEventListener("seeked", seek);
    v.preload = "auto";
    v.load();

    ScrollTrigger.create({
      trigger: root,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        progress = self.progress;
        root.style.setProperty("--p", progress.toFixed(4));
        seek();
      },
    });

    return () => {
      v.removeEventListener("loadedmetadata", seek);
      v.removeEventListener("seeked", seek);
    };
  });

  return (
    <section
      ref={ref}
      data-block="VideoScrub"
      className={`relative ${className}`}
      style={{ height: reduced ? "100svh" : `${(length + 1) * 100}svh`, ["--p" as string]: 0 }}
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <video
          ref={video}
          className="absolute inset-0 h-full w-full object-cover"
          src={src}
          poster={poster}
          muted
          playsInline
          preload="none"
          aria-hidden="true"
          tabIndex={-1}
          data-final
        />
        <div className="relative h-full" data-final>{children}</div>
      </div>
    </section>
  );
}
