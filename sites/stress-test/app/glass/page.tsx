import type { Metadata } from "next";
import { LineReveal } from "@/motion";
import { GlassScene } from "@/motion/GlassScene";
import { NextPage } from "@/components/NextPage";

export const metadata: Metadata = { title: "Glass" };

/* GlassScene: one glass object held on screen and turned by the scroll. The only 3D canvas on this page. */

export default function Glass() {
  return (
    <main>
      <GlassScene length={3} shape="knot" tint="#ffffff" accent="#c6ff3d" ground="#0b0b10">
        <div className="flex h-full flex-col justify-between px-5 pt-[calc(var(--nav)+1.5rem)] pb-10 md:px-10">
          <p className="label">GlassScene / scroll to turn it, move the pointer to look around</p>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h1 className="display max-w-[9ch] text-[clamp(2.3rem,8vw,7.5rem)] leading-[0.95] uppercase">Light, bent.</h1>
            <div className="w-[min(100%,18rem)]">
              <p className="label">Progress</p>
              <div className="mt-3 h-[3px] bg-line">
                <div className="h-full origin-left bg-accent" style={{ transform: "scaleX(var(--p))" }} />
              </div>
            </div>
          </div>
        </div>
      </GlassScene>

      <section className="px-5 py-28 md:px-10">
        <LineReveal className="max-w-[44ch] text-[clamp(1.15rem,1.7vw,1.5rem)] leading-[1.45]">
          The object is real glass in three.js: it bends the bars behind it, blooms where the light is strong and
          carries film grain. On a weak graphics card it draws at a lower pixel ratio, and it stops drawing while it
          is off screen.
        </LineReveal>
      </section>

      <NextPage after="/glass" />
    </main>
  );
}
