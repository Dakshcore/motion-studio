"use client";

import { useEffect, useRef, useState } from "react";
import {
  Dithering,
  DotGrid,
  FlutedGlass,
  GodRays,
  GrainGradient,
  HalftoneDots,
  Heatmap,
  LiquidMetal,
  MeshGradient,
  PaperTexture,
  SmokeRing,
  Voronoi,
  Warp,
  Water,
  Waves,
} from "@paper-design/shaders-react";
import { useStill } from "./core";

type Props = {
  /**
   * Which picture.
   * Drawn from the colours alone: mesh (soft colour mesh), grain (grainy wave), rays (light rays),
   * smoke (smoke ring), dither (pixel-dithered gradient), dots (square-dot grid, still),
   * lines (contour-like wave lines, still), cells (honeycomb cells), warp (iridescent swirl),
   * metal (liquid metal), paper (paper texture), water (water ripples).
   * Needs `image`: fluted (fluted glass), halftone (halftone dots), thermal (heat map of a logo or shape).
   * paper, water and metal also take `image` and then filter it.
   */
  kind?: ShaderFillKind;
  /** A picture for the kinds that filter one. A path under /public or a full address. */
  image?: string;
  /** Three colours: ground, main, highlight. */
  colors?: [string, string, string];
  /** 1 is the default drift. */
  speed?: number;
  /** Size and position. Usually "absolute inset-0". */
  className?: string;
};

export type ShaderFillKind = "mesh" | "grain" | "rays" | "smoke" | "dither" | "dots" | "lines" | "cells" | "warp" | "metal" | "paper" | "water" | "fluted" | "halftone" | "thermal";

/** The kinds that show only the ground colour until they are given an image. */
export const SHADER_FILL_NEEDS_IMAGE: ShaderFillKind[] = ["fluted", "halftone", "thermal"];

/*
  A moving shader background, without three.js. It wraps shaders from
  @paper-design/shaders-react, which are small (no 3D engine is loaded), so this is the
  cheap choice for a hero or a section background. It can be imported from the index.

  It stops while off screen. Under reduced motion, and while the QA gate holds the page
  still (useStill), it holds one fixed frame and draws nothing more.
*/
export function ShaderFill({
  kind = "mesh",
  colors = ["#0f0f0d", "#ff5b24", "#eceae2"],
  speed = 1,
  image,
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
  // For the shaders that never move (dots, lines).
  const sized = {
    maxPixelCount: 1920 * 1080,
    style: { width: "100%", height: "100%" },
  };
  const shared = {
    ...sized,
    speed: still || !inView ? 0 : speed,
    // A fixed starting point, so the still frame is a finished picture.
    frame: 6000,
  };
  // An image fills the box the way a background picture would.
  const pic = image ? { image, fit: "cover" as const } : {};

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
      {kind === "dither" && <Dithering {...shared} colorBack={ground} colorFront={main} shape="warp" type="4x4" size={3} scale={0.8} />}
      {kind === "dots" && (
        <DotGrid {...sized} colorBack={ground} colorFill={main} colorStroke={highlight} shape="square" size={2} gapX={22} gapY={22} strokeWidth={0} sizeRange={0.6} opacityRange={0.7} />
      )}
      {kind === "lines" && (
        <Waves {...sized} colorBack={ground} colorFront={main} shape={2} frequency={0.35} amplitude={0.55} spacing={0.9} proportion={0.06} softness={0.1} rotation={-12} />
      )}
      {kind === "cells" && (
        <Voronoi {...shared} colors={[main, ground]} stepsPerColor={2} colorGap={highlight} colorGlow={ground} distortion={0.4} gap={0.05} glow={0.6} scale={0.6} />
      )}
      {kind === "warp" && (
        <Warp {...shared} colors={[ground, main, highlight]} proportion={0.4} softness={1} shape="edge" shapeScale={0.2} distortion={0.3} swirl={0.8} swirlIterations={10} />
      )}
      {kind === "metal" && (
        <LiquidMetal {...shared} {...pic} colorBack={ground} colorTint={highlight} shape={image ? "none" : "metaballs"} repetition={2.5} softness={0.3} distortion={0.2} contour={0.6} shiftRed={0.3} shiftBlue={0.3} />
      )}
      {kind === "paper" && (
        <PaperTexture {...shared} {...pic} colorBack={ground} colorPaper={highlight} colorShadow={main} roughness={0.5} fiber={0.4} crumples={0.3} folds={0.4} wrinkles={0.2} drops={0} />
      )}
      {kind === "water" && (
        <Water {...shared} {...pic} colorBack={ground} colorHighlight={highlight} highlights={0.12} layering={0.5} edges={0.4} caustic={0.2} waves={0.3} size={0.8} />
      )}
      {kind === "fluted" && image && (
        <FlutedGlass {...shared} {...pic} colorBack={ground} colorShadow={ground} colorHighlight={highlight} size={0.5} distortion={0.5} shadows={0.25} highlights={0.1} blur={0} edges={0.25} shape="lines" distortionShape="prism" />
      )}
      {kind === "halftone" && image && (
        <HalftoneDots {...shared} {...pic} colorBack={ground} colorFront={main} size={0.5} radius={1.25} contrast={0.4} grid="hex" type="gooey" />
      )}
      {kind === "thermal" && image && (
        <Heatmap {...shared} image={image} colorBack={ground} colors={[ground, main, highlight]} contour={0.5} noise={0.05} innerGlow={0.5} outerGlow={0.5} />
      )}
    </div>
  );
}
