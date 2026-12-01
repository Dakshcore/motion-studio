"use client";

import { useMotion } from "./core";

type Props = {
  /** MP4 file, usually in the site's /public folder. */
  src: string;
  /** Still image shown before the video loads, and instead of it under reduced motion. */
  poster: string;
  /** Optional WebM version, tried first by browsers that support it. */
  webm?: string;
  /** Size and position. */
  className?: string;
};

/*
  A silent looping video used as a background. Put it first inside a `relative` section and
  place real HTML on top.

  It plays only while it is on screen, so it costs nothing once the visitor has scrolled past.
  Under reduced motion it never plays: the poster is the final state.

  Video spec: 6 to 12 seconds, a loop whose last frame matches the first, no sound,
  H.264 MP4 with faststart, 1920x1080 or smaller, under about 4 MB.
*/
export function VideoHero({ src, poster, webm, className = "absolute inset-0" }: Props) {
  const ref = useMotion<HTMLVideoElement>(({ root, motion }) => {
    if (!motion) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          // Browsers reject play() when autoplay is blocked. The poster stays, which is fine.
          root.play().catch(() => {});
        } else {
          root.pause();
        }
      },
      { threshold: 0.05 },
    );
    io.observe(root);
    return () => {
      io.disconnect();
      root.pause();
    };
  });

  return (
    <video
      ref={ref}
      data-block="VideoHero"
      className={`${className} h-full w-full object-cover`}
      poster={poster}
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden="true"
      tabIndex={-1}
    >
      {webm ? <source src={webm} type="video/webm" /> : null}
      <source src={src} type="video/mp4" />
    </video>
  );
}
