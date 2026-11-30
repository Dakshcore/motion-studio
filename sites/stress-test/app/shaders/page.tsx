import type { Metadata } from "next";
import { LineReveal, ScrambleText, ShaderFill } from "@/motion";
import type { ShaderFillKind } from "@/motion/ShaderFill";
import { NextPage } from "@/components/NextPage";

export const metadata: Metadata = { title: "Shaders" };

/* ShaderFill, twelve times on one page. It loads no 3D engine, and each one stops while off screen. */

const COLORS: [string, string, string] = ["#0b0b10", "#c6ff3d", "#f1efe9"];

// The kinds drawn from the three colours alone. fluted, halftone and thermal need a picture and are left out.
const KINDS: Array<[ShaderFillKind, string]> = [
  ["mesh", "Soft colour mesh"],
  ["grain", "Grainy wave"],
  ["rays", "Light rays"],
  ["smoke", "Smoke ring"],
  ["dither", "Pixel-dithered gradient"],
  ["dots", "Square-dot grid, still"],
  ["lines", "Wave lines, still"],
  ["cells", "Honeycomb cells"],
  ["metal", "Liquid metal"],
  ["paper", "Paper texture"],
  ["water", "Water ripples"],
];

export default function Shaders() {
  return (
    <main>
      <section className="relative flex h-[100svh] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <ShaderFill kind="warp" colors={COLORS} speed={1.2} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground to-transparent" />
        <ScrambleText as="p" text="ShaderFill / kind: warp" trigger="load" className="label relative" />
        <LineReveal
          as="h1"
          trigger="load"
          className="display relative mt-4 max-w-[12ch] text-[clamp(2.3rem,8vw,7.5rem)] leading-[0.95] uppercase"
        >
          Twelve shaders, no 3D engine.
        </LineReveal>
      </section>

      <section className="px-5 py-24 md:px-10">
        <h2 className="label">The other eleven</h2>
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {KINDS.map(([kind, what], i) => (
            <li key={kind} className="border border-line">
              <div className="relative aspect-[4/3] overflow-hidden">
                <ShaderFill kind={kind} colors={COLORS} speed={0.6 + (i % 4) * 0.3} />
              </div>
              <div className="flex items-baseline justify-between gap-4 border-t border-line p-4">
                <h3 className="display text-[1.15rem] leading-none">{kind}</h3>
                <p className="font-mono text-[12px] text-muted">{what}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <NextPage after="/shaders" />
    </main>
  );
}
