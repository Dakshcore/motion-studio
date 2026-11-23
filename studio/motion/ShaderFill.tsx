"use client";

import { useEffect, useRef, useState } from "react";
import { GodRays, GrainGradient, MeshGradient, SmokeRing } from "@paper-design/shaders-react";
import { useStill } from "./core";

type Props = {
  /** Which picture: a soft colour mesh, a grainy wave, light rays, or a ring of smoke. */
  kind?: "mesh" | "grain" | "rays" | "smoke";
  /** Three colours: ground, main, highlight. */
  colors?: [string, string, string];
  /** 1 is the default drift. */
  speed?: number;
  /** Size and position. Usually "absolute inset-0". */
  className?: string;
};

/*
  A moving shader background, without three.js. It wraps four shaders from
  @paper-design/shaders-react, which are small (no 3D engine is loaded), so this is the
  cheap choice for a hero or a section background. It can be imported from the index.

  It stops while off screen. Under reduced motion, and while the QA gate holds the page
  still (useStill), it holds one fixed frame and draws nothing more.
*/
export function ShaderFill({
  kind = "mesh",
  colors = ["#0f0f0d", "#ff5b24", "#eceae2"],
  speed = 1,
  className = "absolute inset-0",
}: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  // True under reduced motion and while the QA gate holds the page still.
  const still = useStill();
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const [ground, main, highlight] = colors;
  const shared = {
    speed: still || !inView ? 0 : speed,
    // A fixed starting point, so the still frame is a finished picture.
    frame: 6000,
    maxPixelCount: 1920 * 1080,
    style: { width: "100%", height: "100%" },
  };

  return (
    <div ref={wrap} data-block="ShaderFill" className={className} style={{ background: ground }} aria-hidden="true">
      {kind === "mesh" && (
        <MeshGradient {...shared} colors={[ground, main, ground, main, ground, highlight]} distortion={0.9} swirl={0.6} grainOverlay={0.15} />
      )}
      {kind === "grain" && (
        <GrainGradient {...shared} colorBack={ground} colors={[main, highlight]} softness={0.7} intensity={0.35} noise={0.4} shape="wave" />
      )}
      {kind === "rays" && (
        <GodRays
          {...shared}
          colorBack={ground}
          colorBloom={main}
          colors={[main, highlight]}
          offsetY={-0.6}
          spotty={0.3}
          midSize={0.2}
          midIntensity={0.4}
          density={0.35}
          intensity={0.8}
          bloom={0.4}
        />
      )}
      {kind === "smoke" && (
        <SmokeRing {...shared} colorBack={ground} colors={[main, highlight]} noiseScale={3} thickness={0.6} radius={0.3} noiseIterations={8} />
      )}
    </div>
  );
}
