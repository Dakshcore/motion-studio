"use client";

import { useState } from "react";
import { PinScrub, useReducedMotion } from "@/motion";

type Props = {
  beats: string[];
};

/* The signature moment: a repair told one beat per scroll, held in a pinned section. */
export function StoryBeats({ beats }: Props) {
  const [active, setActive] = useState(0);
  const reduced = useReducedMotion();

  return (
    <PinScrub
      length={beats.length}
      onProgress={(p) => setActive(Math.min(beats.length - 1, Math.floor(p * beats.length)))}
      className="flex h-[100svh] flex-col justify-center gap-6 px-5 md:px-10"
    >
      <p className="label">One repair, one beat per scroll</p>
      <ol className="flex flex-col gap-4">
        {beats.map((beat, i) => (
          <li
            key={beat}
            className="display max-w-[30ch] text-[clamp(1.5rem,4.5vw,2.8rem)] leading-[1.1] transition-opacity duration-300"
            style={{ opacity: reduced || i === active ? 1 : 0.25 }}
          >
            {beat}
          </li>
        ))}
      </ol>
    </PinScrub>
  );
}
