"use client";

import { gsap, useMotion } from "./core";

type Props = {
  /** MP4 file, usually in the site's /public folder. */
  src: string;
  /** Still image shown before the video loads, and instead of it under reduced motion. */
  poster: string;
  /** Optional WebM version, tried first by browsers that support it. */
  webm?: string;
  /**
   * Seconds of dissolve from the end of the clip into its start. Leave it out for a clip whose
   * last frame matches its first. Set it (1 is a good start) for a clip that does not loop
   * cleanly, so the restart is a dissolve and not a jump.
   */
  crossfade?: number;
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

  With `crossfade` the clip need not loop cleanly: two players hold the same file, and near the
  end the second starts from zero and fades in over the first. The clip must be longer than
  twice the crossfade, or it loops plainly. The idea of two players is from the hero prompts at
  github.com/ehesanulhaque-26/websiteprompts; the code is this studio's own.
*/
export function VideoHero({ crossfade = 0, ...rest }: Props) {
  return crossfade > 0 ? <Crossfade crossfade={crossfade} {...rest} /> : <Plain {...rest} />;
}

function Sources({ src, webm }: Pick<Props, "src" | "webm">) {
  return (
    <>
      {webm ? <source src={webm} type="video/webm" /> : null}
      <source src={src} type="video/mp4" />
    </>
  );
}

function Plain({ src, poster, webm, className = "absolute inset-0" }: Omit<Props, "crossfade">) {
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
      <Sources src={src} webm={webm} />
    </video>
  );
}

function Crossfade({ src, poster, webm, crossfade, className = "absolute inset-0" }: Props & { crossfade: number }) {
  const ref = useMotion<HTMLDivElement>(
    ({ root, motion }) => {
      if (!motion) return;
      const players = Array.from(root.querySelectorAll("video"));
      let front = players[0];
      let back = players[1];
      let fade: gsap.core.Tween | null = null;
      let visible = false;
      let frozen = document.documentElement.hasAttribute("data-motion-freeze");

      const play = (video: HTMLVideoElement) => video.play().catch(() => {});

      const onTime = () => {
        if (fade || !visible || frozen) return;
        const left = front.duration - front.currentTime;
        // timeupdate comes about four times a second, so start a little early.
        if (!(front.duration > crossfade * 2) || !(left <= crossfade + 0.25)) return;
        const outgoing = front;
        const incoming = back;
        incoming.currentTime = 0;
        play(incoming);
        gsap.set(outgoing, { zIndex: 0 });
        gsap.set(incoming, { zIndex: 1, opacity: 0 });
        fade = gsap.to(incoming, {
          opacity: 1,
          duration: crossfade,
          ease: "none",
          onComplete: () => {
            // Swap only now: the old player has to keep running under the dissolve.
            outgoing.pause();
            gsap.set(outgoing, { opacity: 0 });
            front = incoming;
            back = outgoing;
            fade = null;
          },
        });
      };

      // A clip too short to dissolve, or a missed timeupdate, restarts plainly.
      const onEnded = (event: Event) => {
        if (fade || event.target !== front || !visible || frozen) return;
        front.currentTime = 0;
        play(front);
      };

      const onFreeze = () => {
        frozen = true;
        fade?.pause();
        players.forEach((video) => video.pause());
      };

      const io = new IntersectionObserver(
        ([entry]) => {
          visible = entry.isIntersecting;
          if (frozen) return;
          if (visible) {
            play(front);
            if (fade) {
              play(back);
              fade.resume();
            }
          } else {
            fade?.pause();
            players.forEach((video) => video.pause());
          }
        },
        { threshold: 0.05 },
      );
      io.observe(root);
      players.forEach((video) => {
        video.addEventListener("timeupdate", onTime);
        video.addEventListener("ended", onEnded);
      });
      window.addEventListener("motion:freeze", onFreeze);

      return () => {
        io.disconnect();
        window.removeEventListener("motion:freeze", onFreeze);
        fade?.kill();
        players.forEach((video) => {
          video.removeEventListener("timeupdate", onTime);
          video.removeEventListener("ended", onEnded);
          video.pause();
        });
        // Back to the rendered state: first player shown, second hidden.
        gsap.set(players, { clearProps: "zIndex" });
        gsap.set(players[0], { opacity: 1 });
        gsap.set(players[1], { opacity: 0 });
      };
    },
    [crossfade],
  );

  const shared = {
    className: "absolute inset-0 h-full w-full object-cover",
    muted: true,
    playsInline: true,
    "aria-hidden": true,
    tabIndex: -1,
  } as const;

  return (
    <div ref={ref} data-block="VideoHero" className={`${className} overflow-hidden`}>
      <video {...shared} poster={poster} preload="metadata">
        <Sources src={src} webm={webm} />
      </video>
      {/* The second player loads nothing until the first dissolve asks for it. */}
      <video {...shared} preload="none" style={{ opacity: 0 }}>
        <Sources src={src} webm={webm} />
      </video>
    </div>
  );
}
