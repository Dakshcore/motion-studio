"use client";

import { useRef, useState, type ComponentType, type ReactNode } from "react";
import {
  CharReveal,
  ClipReveal,
  DrawPath,
  HorizontalTrack,
  LineReveal,
  Magnetic,
  MorphShape,
  Parallax,
  PinScrub,
  ScrambleText,
  ShaderFill,
  Tilt,
  WorkGrid,
  ProcessSteps,
  PricingTiers,
  FaqList,
  QuoteBlock,
  VideoHero,
  VideoScrub,
} from "@/motion";
import type { ShaderFillKind } from "@/motion/ShaderFill";
import { Marquee } from "@/motion/Marquee";
import { CountUp } from "@/motion/CountUp";
import { StackCards } from "@/motion/StackCards";
import { Carousel } from "@/motion/Carousel";
import { Cursor } from "@/motion/Cursor";
import { ImageTrail } from "@/motion/ImageTrail";
import { Sound } from "@/motion/Sound";
import { MarkerText } from "@/motion/MarkerText";
import { SplitFlap } from "@/motion/SplitFlap";
import { LightboxGrid } from "@/motion/LightboxGrid";
import { ScrollIndex } from "@/motion/ScrollIndex";
import { ShaderHero } from "@/motion/ShaderHero";
import { ShardScene } from "@/motion/ShardScene";
import { GlassScene } from "@/motion/GlassScene";
import { BlobHero } from "@/motion/BlobHero";

/* One live demo per block, keyed by the block's slug in registry.ts. */

const Pad = ({ children = "Scroll" }: { children?: ReactNode }) => (
  <div className="flex h-[70svh] items-center justify-center">
    <p className="label">{children}</p>
  </div>
);

const Screen = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <section className={`flex min-h-[calc(100svh-var(--bar))] flex-col justify-end px-5 pb-10 md:px-10 ${className}`}>
    {children}
  </section>
);

/* Small control panel for blocks whose look is set per client. */
function Controls({ children }: { children: ReactNode }) {
  return (
    <div className="fixed right-4 bottom-4 z-40 grid gap-3 border border-line bg-ground/90 p-4 font-mono text-[12px] backdrop-blur">
      {children}
    </div>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-4 text-muted">
      {label}
      {children}
    </label>
  );
}
const Color = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-6 w-10 bg-transparent" />
);

function SmoothScrollDemo() {
  const words = ["Glide", "not", "step.", "Native", "scroll,", "smoothed", "by", "Lenis."];
  return (
    <div className="px-5 py-24 md:px-10">
      {words.map((w, i) => (
        <p key={i} className="wide text-[clamp(3rem,13vw,13rem)] leading-[0.95] uppercase">
          {w}
        </p>
      ))}
    </div>
  );
}

function PinScrubDemo() {
  const num = useRef<HTMLParagraphElement>(null);
  return (
    <>
      <Pad />
      <PinScrub
        length={2}
        onProgress={(p) => {
          if (num.current) num.current.textContent = p.toFixed(2);
        }}
        className="flex h-[100svh] flex-col justify-center gap-10 px-5 md:px-10"
      >
        <p ref={num} className="wide text-[clamp(5rem,22vw,22rem)] leading-[0.8] text-accent">
          1.00
        </p>
        <div className="h-[2px] bg-line">
          <div className="h-full origin-left bg-ink" style={{ transform: "scaleX(var(--p))" }} />
        </div>
        <div className="flex items-center gap-6">
          <div className="size-16 bg-accent" style={{ transform: "rotate(calc(var(--p) * 1turn))" }} />
          <p className="max-w-[40ch] text-muted">
            The number, the bar and the square all read one CSS variable, <span className="font-mono">--p</span>.
          </p>
        </div>
      </PinScrub>
      <Pad>Released</Pad>
    </>
  );
}

function HorizontalTrackDemo() {
  return (
    <>
      <Pad />
      <HorizontalTrack className="border-y border-line">
        {["Brief", "Concept", "Blocks", "Build", "Publish"].map((step, i) => (
          <article
            key={step}
            className="flex h-full w-[82vw] shrink-0 flex-col justify-between border-l border-line px-5 py-10 first:border-l-0 md:w-[44vw] md:px-10"
          >
            <p className="label">Step {i + 1} of 5</p>
            <h3 className="wide text-[clamp(2.5rem,7vw,7rem)] leading-none">{step}</h3>
          </article>
        ))}
      </HorizontalTrack>
      <Pad>Released</Pad>
    </>
  );
}

function DrawPathDemo() {
  return (
    <>
      <Pad />
      <div className="px-5 md:px-10">
        <DrawPath
          viewBox="0 0 1200 240"
          d="M 8 200 C 220 200, 260 40, 460 40 S 700 200, 900 150 S 1120 30, 1192 30"
        />
      </div>
      <Pad>Scroll back up to undraw it</Pad>
    </>
  );
}

function ParallaxDemo() {
  return (
    <>
      <Pad />
      <section className="relative h-[120svh] overflow-hidden border-y border-line">
        <Parallax speed={-0.5} className="absolute inset-x-0 top-[18%]">
          <p className="wide text-center text-[clamp(4rem,20vw,20rem)] leading-none text-line">DEPTH</p>
        </Parallax>
        <Parallax speed={0.35} className="absolute top-[30%] left-[12%]">
          <div className="h-[36svh] w-[26vw] bg-accent" />
        </Parallax>
        <Parallax speed={-1.1} className="absolute top-[52%] right-[14%]">
          <div className="h-[30svh] w-[22vw] bg-ink" />
        </Parallax>
      </section>
      <Pad />
    </>
  );
}

function ClipRevealDemo() {
  const tiles: Array<["bottom" | "left" | "top", string]> = [
    ["bottom", "linear-gradient(160deg, #ff5b24, #3a1206)"],
    ["left", "linear-gradient(200deg, #eceae2, #77756c)"],
    ["top", "linear-gradient(20deg, #2c2b27, #ff5b24)"],
  ];
  return (
    <>
      <Pad />
      <div className="grid gap-5 px-5 md:grid-cols-3 md:px-10">
        {tiles.map(([from, bg], i) => (
          <ClipReveal key={from} from={from} className={`aspect-[4/5] ${i === 1 ? "md:mt-32" : ""}`}>
            <div className="flex h-full w-full items-end p-5" style={{ background: bg }}>
              <span className="font-mono text-[12px] text-ground">from {from}</span>
            </div>
          </ClipReveal>
        ))}
      </div>
      <Pad>Put real photos here</Pad>
    </>
  );
}

function LineRevealDemo() {
  return (
    <>
      <Screen>
        <LineReveal as="h1" trigger="load" className="wide max-w-[14ch] text-[clamp(2.6rem,9vw,9rem)] leading-[0.94] uppercase">
          Lines rise out of a mask.
        </LineReveal>
      </Screen>
      <section className="grid gap-16 px-5 py-40 md:px-10">
        <LineReveal className="max-w-[52ch] text-[22px] leading-[1.45]">
          The text is split into lines. Each line sits in a box that hides overflow, starts one line height lower
          and slides up. The words stay real HTML, so they can be selected, searched and read aloud.
        </LineReveal>
        <LineReveal as="h2" stagger={0.18} duration={0.9} className="wide max-w-[16ch] text-[clamp(2rem,6vw,6rem)] leading-none">
          Slower, with a longer gap between lines.
        </LineReveal>
      </section>
    </>
  );
}

function MagneticDemo() {
  return (
    <Screen className="items-center justify-center !pb-0">
      <Magnetic className="inline-block p-10">
        <a href="#use" className="inline-block bg-accent px-8 py-5 font-mono text-[14px] tracking-[0.04em] text-ground">
          Start a project
        </a>
      </Magnetic>
      <p className="label mt-6">Move the pointer near the button</p>
    </Screen>
  );
}

function TiltDemo() {
  return (
    <Screen className="items-center justify-center !pb-0">
      <div className="grid gap-10 md:grid-cols-2">
        {[
          ["Poster", "bg-accent text-ground"],
          ["Object", "border border-line"],
        ].map(([name, cls]) => (
          <Tilt key={name} max={12}>
            <article className={`flex aspect-[4/5] w-[min(70vw,20rem)] flex-col justify-between p-6 ${cls}`}>
              <p className="font-mono text-[12px] tracking-[0.08em] uppercase">Tilt</p>
              <h3 className="wide text-[2.5rem] leading-none">{name}</h3>
            </article>
          </Tilt>
        ))}
      </div>
    </Screen>
  );
}

function ShaderHeroDemo() {
  const [a, setA] = useState("#0f0f0d");
  const [b, setB] = useState("#ff5b24");
  const [c, setC] = useState("#eceae2");
  const [speed, setSpeed] = useState(1);
  const [grain, setGrain] = useState(0.06);
  return (
    <>
      <section className="relative flex h-[calc(100svh-var(--bar))] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <ShaderHero colors={[a, b, c]} speed={speed} grain={grain} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/85 to-transparent" />
        <h1 className="wide relative max-w-[12ch] text-[clamp(2.6rem,9vw,9rem)] leading-[0.94] uppercase">
          Colour from the brief.
        </h1>
      </section>
      <Pad>Scroll shifts the flow</Pad>
      <Controls>
        <Field label="ground"><Color value={a} onChange={setA} /></Field>
        <Field label="main"><Color value={b} onChange={setB} /></Field>
        <Field label="highlight"><Color value={c} onChange={setC} /></Field>
        <Field label={`speed ${speed.toFixed(1)}`}>
          <input type="range" min={0} max={4} step={0.1} value={speed} onChange={(e) => setSpeed(+e.target.value)} />
        </Field>
        <Field label={`grain ${grain.toFixed(2)}`}>
          <input type="range" min={0} max={0.15} step={0.01} value={grain} onChange={(e) => setGrain(+e.target.value)} />
        </Field>
      </Controls>
    </>
  );
}

function ShardSceneDemo() {
  const [color, setColor] = useState("#eceae2");
  const [accent, setAccent] = useState("#ff5b24");
  const [assemble, setAssemble] = useState(false);
  return (
    <>
      <ShardScene length={2} color={color} accent={accent} assemble={assemble} lines={["Whole", "Apart"]} linesClassName="uppercase">
        <p className="label absolute top-[calc(var(--bar)+1.5rem)] left-5 md:left-10">Scroll to break it. Move the pointer to look around.</p>
      </ShardScene>
      <Pad>Released</Pad>
      <Controls>
        <Field label="body"><Color value={color} onChange={setColor} /></Field>
        <Field label="accent"><Color value={accent} onChange={setAccent} /></Field>
        <Field label="assemble">
          <input type="checkbox" checked={assemble} onChange={(e) => setAssemble(e.target.checked)} />
        </Field>
      </Controls>
    </>
  );
}

function CharRevealDemo() {
  const [from, setFrom] = useState<"start" | "center" | "end" | "random">("start");
  const [run, setRun] = useState(0);
  return (
    <>
      <Screen>
        <CharReveal key={`${from}-${run}`} as="h1" trigger="load" from={from} className="wide text-[clamp(3rem,12vw,12rem)] leading-[0.94] uppercase">
          Letter by letter
        </CharReveal>
      </Screen>
      <Pad>Scroll for the scrubbed version</Pad>
      <section className="px-5 py-[30svh] md:px-10">
        <CharReveal trigger="scrub" from="center" className="wide text-[clamp(2.6rem,10vw,10rem)] leading-[0.94] uppercase">
          Tied to the scroll
        </CharReveal>
      </section>
      <Pad>End</Pad>
      <Controls>
        <Field label="from">
          <select value={from} onChange={(e) => setFrom(e.target.value as typeof from)} className="bg-ground">
            {["start", "center", "end", "random"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        <button type="button" onClick={() => setRun((n) => n + 1)} className="border border-line px-2 py-1 text-left">
          Play again
        </button>
      </Controls>
    </>
  );
}

function ScrambleTextDemo() {
  const [run, setRun] = useState(0);
  const rows = ["Index 01 / Studio", "Selected work 2024 to 2026", "Lisbon 38.7223 N 9.1393 W", "Available from March"];
  return (
    <>
      <Screen>
        <div key={run} className="grid gap-3 font-mono text-[clamp(1rem,2.4vw,2rem)] uppercase">
          {rows.map((row, i) => (
            <ScrambleText key={row} as="p" text={row} trigger="load" delay={i * 0.15} />
          ))}
        </div>
        <p className="label mt-10">Hover these</p>
        <nav className="mt-3 flex flex-wrap gap-x-8 gap-y-2 font-mono text-[1.1rem] uppercase">
          {["Work", "About", "Journal", "Contact"].map((item) => (
            <ScrambleText key={item} text={item} trigger="hover" className="cursor-pointer" />
          ))}
        </nav>
      </Screen>
      <Pad>Scroll</Pad>
      <section className="px-5 py-[20svh] md:px-10">
        <ScrambleText as="h2" text="Settles as it arrives" chars="01" duration={1.6} className="block font-mono text-[clamp(1.6rem,6vw,6rem)] uppercase" />
      </section>
      <Pad>End</Pad>
      <Controls>
        <button type="button" onClick={() => setRun((n) => n + 1)} className="border border-line px-2 py-1 text-left">
          Play again
        </button>
      </Controls>
    </>
  );
}

/* Four outlines in one 100 by 100 box: circle, square, triangle, four-point star. */
const morphShapes = [
  "M50 8 A42 42 0 1 1 49.99 8 Z",
  "M12 12 H88 V88 H12 Z",
  "M50 8 L92 86 H8 Z",
  "M50 4 L61 39 L96 50 L61 61 L50 96 L39 61 L4 50 L39 39 Z",
];

function MorphShapeDemo() {
  return (
    <>
      <Screen>
        <div className="flex items-end justify-between gap-8">
          <h1 className="wide max-w-[10ch] text-[clamp(2.6rem,8vw,8rem)] leading-[0.94] uppercase">One shape, four states.</h1>
          <MorphShape shapes={morphShapes} mode="loop" className="size-[min(38vw,22rem)] shrink-0 text-accent" />
        </div>
      </Screen>
      <Pad>Scroll drives this one</Pad>
      <section className="flex justify-center px-5 py-[30svh]">
        <MorphShape shapes={morphShapes} mode="scrub" fill="none" stroke="currentColor" strokeWidth={0.6} className="size-[min(70vw,56svh)]" />
      </section>
      <Pad>End</Pad>
    </>
  );
}

const SHADER_KINDS: ShaderFillKind[] = ["mesh", "grain", "rays", "smoke", "dither", "dots", "lines", "cells", "warp", "metal", "paper", "water", "fluted", "halftone", "thermal"];

function ShaderFillDemo() {
  const [kind, setKind] = useState<ShaderFillKind>("mesh");
  const [image, setImage] = useState("");
  const [a, setA] = useState("#0f0f0d");
  const [b, setB] = useState("#ff5b24");
  const [c, setC] = useState("#eceae2");
  const [speed, setSpeed] = useState(1);
  return (
    <>
      <section className="relative flex h-[calc(100svh-var(--bar))] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <ShaderFill kind={kind} colors={[a, b, c]} speed={speed} image={image || undefined} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/85 to-transparent" />
        <h1 className="wide relative max-w-[12ch] text-[clamp(2.6rem,9vw,9rem)] leading-[0.94] uppercase">No 3D engine loaded.</h1>
      </section>
      <Pad>It stops while off screen</Pad>
      <Controls>
        <Field label="kind">
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="bg-ground">
            {SHADER_KINDS.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="image">
          <input value={image} onChange={(e) => setImage(e.target.value)} placeholder="/video/placeholder-poster.jpg" className="w-56 bg-ground" />
        </Field>
        <Field label="ground"><Color value={a} onChange={setA} /></Field>
        <Field label="main"><Color value={b} onChange={setB} /></Field>
        <Field label="highlight"><Color value={c} onChange={setC} /></Field>
        <Field label={`speed ${speed.toFixed(1)}`}>
          <input type="range" min={0} max={3} step={0.1} value={speed} onChange={(e) => setSpeed(+e.target.value)} />
        </Field>
      </Controls>
    </>
  );
}

function GlassSceneDemo() {
  const [shape, setShape] = useState<"knot" | "ring" | "gem" | "orb">("knot");
  const [tint, setTint] = useState("#ffffff");
  const [accent, setAccent] = useState("#ff5b24");
  return (
    <>
      <GlassScene length={2} shape={shape} tint={tint} accent={accent} ground="#0f0f0d">
        <div className="flex h-full flex-col justify-between px-5 pt-[calc(var(--bar)+1.5rem)] pb-10 md:px-10">
          <p className="label">Scroll to turn it. Move the pointer to look around.</p>
          <h2 className="wide max-w-[10ch] text-[clamp(2.5rem,8vw,8rem)] leading-none uppercase">Light, bent.</h2>
        </div>
      </GlassScene>
      <Pad>Released</Pad>
      <Controls>
        <Field label="shape">
          <select value={shape} onChange={(e) => setShape(e.target.value as typeof shape)} className="bg-ground">
            {["knot", "ring", "gem", "orb"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="tint"><Color value={tint} onChange={setTint} /></Field>
        <Field label="accent"><Color value={accent} onChange={setAccent} /></Field>
      </Controls>
    </>
  );
}

function BlobHeroDemo() {
  const [color, setColor] = useState("#eceae2");
  const [accent, setAccent] = useState("#ff5b24");
  const [amount, setAmount] = useState(0.3);
  return (
    <>
      <section className="relative flex h-[calc(100svh-var(--bar))] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <BlobHero color={color} accent={accent} amount={amount} />
        <h1 className="wide relative max-w-[12ch] text-[clamp(2.6rem,9vw,9rem)] leading-[0.94] uppercase">
          A body that breathes.
        </h1>
      </section>
      <Pad>Scrolling away stirs it</Pad>
      <Controls>
        <Field label="body"><Color value={color} onChange={setColor} /></Field>
        <Field label="light"><Color value={accent} onChange={setAccent} /></Field>
        <Field label={`amount ${amount.toFixed(2)}`}>
          <input type="range" min={0} max={0.6} step={0.02} value={amount} onChange={(e) => setAmount(+e.target.value)} />
        </Field>
      </Controls>
    </>
  );
}

/* The clips in /public/video are ffmpeg placeholders. Swap in output from the video generator. */
function VideoHeroDemo() {
  return (
    <>
      <section className="relative flex h-[calc(100svh-var(--bar))] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <VideoHero src="/video/placeholder-loop.mp4" poster="/video/placeholder-poster.jpg" />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/85 to-transparent" />
        <h1 className="wide relative max-w-[12ch] text-[clamp(2.6rem,9vw,9rem)] leading-[0.94] uppercase">
          Film behind the words.
        </h1>
      </section>
      <Pad>Scroll away and it pauses</Pad>
      <section className="relative flex h-[calc(100svh-var(--bar))] flex-col justify-end overflow-hidden px-5 pb-10 md:px-10">
        <VideoHero src="/video/placeholder-loop.mp4" poster="/video/placeholder-poster.jpg" crossfade={1} />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ground/85 to-transparent" />
        <p className="wide relative max-w-[16ch] text-[clamp(2rem,6vw,6rem)] leading-[0.94] uppercase">
          crossfade: the end dissolves into the start.
        </p>
      </section>
    </>
  );
}

function VideoScrubDemo() {
  return (
    <>
      <VideoScrub src="/video/placeholder-scrub.mp4" poster="/video/placeholder-poster.jpg" length={3}>
        <div className="flex h-full flex-col justify-between px-5 pt-[calc(var(--bar)+1.5rem)] pb-10 md:px-10">
          <p className="label">Scroll down to play. Scroll up to rewind.</p>
          <div className="flex items-end justify-between">
            <h2 className="wide text-[clamp(2.5rem,8vw,8rem)] leading-none" style={{ opacity: "calc(1 - var(--p) * 2.5)" }}>
              First frame
            </h2>
            <h2
              className="wide text-[clamp(2.5rem,8vw,8rem)] leading-none text-accent"
              style={{ opacity: "calc(var(--p) * 2.5 - 1.5)" }}
            >
              Last frame
            </h2>
          </div>
        </div>
      </VideoScrub>
      <Pad>Released</Pad>
    </>
  );
}

const sample = (n: string) => `Sample ${n}`;

function WorkGridDemo() {
  return (
    <WorkGrid
      label="Work"
      heading="Sample projects"
      items={[
        { title: sample("project one"), client: "Sample client", summary: "Sample one-line result.", href: "#" },
        { title: sample("project two"), client: "Sample client", summary: "Sample one-line result, no image." },
        { title: sample("project three"), summary: "Sample one-line result, no client." },
        { title: sample("project four"), client: "Sample client", summary: "Sample one-line result.", href: "#" },
      ]}
    />
  );
}

function ProcessStepsDemo() {
  return (
    <ProcessSteps
      label="Process"
      heading="Sample process"
      steps={[1, 2, 3, 4].map((n) => ({ title: sample(`step ${n}`), text: "Sample text for this step. It says what happens and what the client gets." }))}
    />
  );
}

function PricingTiersDemo() {
  return (
    <PricingTiers
      label="Pricing"
      heading="Sample tiers"
      tiers={[
        { name: "Sample tier one", price: "$000", note: "Sample note", includes: ["Sample item one", "Sample item two"], cta: { label: "Sample action", href: "#" } },
        { name: "Sample tier two", price: "$000", note: "Sample note", includes: ["Sample item one", "Sample item two", "Sample item three"], cta: { label: "Sample action", href: "#" }, featured: true },
        { name: "Sample tier three", price: "$000", includes: ["Sample item one", "Sample item two"] },
      ]}
    />
  );
}

function FaqListDemo() {
  return (
    <FaqList
      label="FAQ"
      heading="Sample questions"
      items={[1, 2, 3, 4].map((n) => ({ q: sample(`question ${n}?`), a: "Sample answer. It stays in the page when closed, so a crawler can read it." }))}
    />
  );
}

function QuoteBlockDemo() {
  return (
    <QuoteBlock
      label="Testimonial"
      quote="Sample quote. It is long enough to wrap over a few lines, so you can watch it rise line by line as it enters the screen."
      name="Sample person"
      role="Sample role, Sample company"
    />
  );
}

function MarqueeDemo() {
  const [speed, setSpeed] = useState(60);
  const [dir, setDir] = useState<"left" | "right">("left");
  const [boost, setBoost] = useState(0);
  const words = ["Sample one", "Sample two", "Sample three", "Sample four", "Sample five", "Sample six"];
  return (
    <>
    <Screen className="items-center justify-center !pb-0">
      <Marquee speed={speed} direction={dir} scrollBoost={boost} gap="4rem" className="w-full py-6">
        {words.map((w) => (
          <span key={w} className="wide text-[2.5rem] leading-none whitespace-nowrap">
            {w}
          </span>
        ))}
      </Marquee>
      <p className="label mt-6">Hover the row to slow it</p>
      <Controls>
        <Field label="Speed">
          <input type="range" min={20} max={240} value={speed} onChange={(e) => setSpeed(+e.target.value)} />
        </Field>
        <Field label="Direction">
          <select value={dir} onChange={(e) => setDir(e.target.value as "left" | "right")} className="bg-transparent">
            <option value="left">left</option>
            <option value="right">right</option>
          </select>
        </Field>
        <Field label={`Scroll boost ${boost}`}>
          <input type="range" min={0} max={3} step={0.5} value={boost} onChange={(e) => setBoost(+e.target.value)} />
        </Field>
      </Controls>
    </Screen>
    <Pad>Set a scroll boost, then scroll</Pad>
    <Pad>End</Pad>
    </>
  );
}

function CountUpDemo() {
  const stats: Array<[number, number, string]> = [
    [1200, 0, "+"],
    [98.6, 1, "%"],
    [4.2, 1, "s"],
  ];
  return (
    <>
      <Pad>Scroll</Pad>
      <Screen className="items-center justify-center !pb-0">
        <div className="grid gap-12 md:grid-cols-3">
          {stats.map(([v, d, s], i) => (
            <div key={i} className="border border-line p-6">
              <CountUp value={v} decimals={d} suffix={s} className="wide text-[4rem] leading-none" />
              <p className="label mt-3">Sample figure {i + 1}</p>
            </div>
          ))}
        </div>
      </Screen>
    </>
  );
}

function StackCardsDemo() {
  const [offset, setOffset] = useState(24);
  const [scale, setScale] = useState(0.06);
  return (
    <>
      <Pad />
      <div className="px-5 md:px-10">
        <StackCards offset={offset} scale={scale}>
          {["One", "Two", "Three", "Four"].map((t, i) => (
            <article key={t} className="flex h-[60svh] flex-col justify-between border border-line bg-ground p-8">
              <p className="label">Card {i + 1} of 4</p>
              <h3 className="wide text-[clamp(2.5rem,7vw,6rem)] leading-none">{t}</h3>
            </article>
          ))}
        </StackCards>
      </div>
      <Pad>Released</Pad>
      <Controls>
        <Field label="offset">
          <input type="range" min={0} max={48} value={offset} onChange={(e) => setOffset(+e.target.value)} />
        </Field>
        <Field label="scale">
          <input type="range" min={0} max={0.15} step={0.01} value={scale} onChange={(e) => setScale(+e.target.value)} />
        </Field>
      </Controls>
    </>
  );
}

function CarouselDemo() {
  const [controls, setControls] = useState(true);
  return (
    <>
      <Screen>
        <Carousel label="Sample slides" controls={controls}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <article key={n} className="flex aspect-[4/3] flex-col justify-between border border-line p-6">
              <p className="label">Slide {n}</p>
              <h3 className="wide text-[clamp(1.5rem,3vw,2.5rem)] leading-none">Sample {n}</h3>
            </article>
          ))}
        </Carousel>
      </Screen>
      <Controls>
        <Field label="controls">
          <input type="checkbox" checked={controls} onChange={(e) => setControls(e.target.checked)} />
        </Field>
      </Controls>
    </>
  );
}

function CursorDemo() {
  const [variant, setVariant] = useState<"dot" | "ring" | "spotlight">("ring");
  const [color, setColor] = useState("#ffffff");
  const [hide, setHide] = useState(false);
  return (
    <Screen className="items-center justify-center !pb-0">
      <Cursor variant={variant} color={color} size={variant === "spotlight" ? 28 : 32} hideNative={hide} />
      <div className="flex gap-6">
        <a href="#use" className="border border-line px-6 py-4 font-mono text-[13px]">A link</a>
        <a href="#use" data-cursor="View" className="border border-line px-6 py-4 font-mono text-[13px]">With label</a>
      </div>
      <p className="label mt-6">Move the pointer over the links</p>
      <Controls>
        <Field label="Variant">
          <select value={variant} onChange={(e) => setVariant(e.target.value as typeof variant)} className="bg-transparent">
            <option value="dot">dot</option>
            <option value="ring">ring</option>
            <option value="spotlight">spotlight</option>
          </select>
        </Field>
        <Field label="Colour"><Color value={color} onChange={setColor} /></Field>
        <Field label="Hide native"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /></Field>
      </Controls>
    </Screen>
  );
}

const TRAIL_IMAGES = Array.from({ length: 6 }, () => "/video/placeholder-poster.jpg");

function ImageTrailDemo() {
  const [every, setEvery] = useState(90);
  return (
    <>
      <ImageTrail images={TRAIL_IMAGES} every={every} className="flex min-h-[calc(100svh-var(--bar))] items-center justify-center">
        <p className="label">Move the pointer across this section</p>
      </ImageTrail>
      <Controls>
        <Field label="Every (px)">
          <input type="range" min={40} max={240} value={every} onChange={(e) => setEvery(+e.target.value)} />
        </Field>
      </Controls>
    </>
  );
}

const SOUND_FILES = [
  ...[1, 2, 3, 4, 5].map((n) => `click${n}`),
  "mouseclick1",
  "mouserelease1",
  ...[1, 2, 3, 4, 5, 6].map((n) => `rollover${n}`),
  ...Array.from({ length: 38 }, (_, i) => `switch${i + 1}`),
];

function SoundDemo() {
  const [click, setClick] = useState("click1");
  const [hover, setHover] = useState("rollover1");
  const [volume, setVolume] = useState(0.25);
  const [muted, setMuted] = useState(false);
  const pick = (value: string, set: (v: string) => void) => (
    <select value={value} onChange={(e) => set(e.target.value)} className="bg-transparent">
      <option value="">none</option>
      {SOUND_FILES.map((f) => (
        <option key={f} value={f}>{f}</option>
      ))}
    </select>
  );
  const src = (f: string) => (f ? `/sounds/ui/${f}.ogg` : undefined);
  return (
    <Screen className="items-center justify-center !pb-0">
      <Sound click={src(click)} hover={src(hover)} volume={volume} muted={muted}>
        <button className="border border-line px-8 py-5 font-mono text-[13px]">Click or hover me</button>
      </Sound>
      <p className="label mt-6">Fifty sounds from Kenney UI Audio (CC0)</p>
      <Controls>
        <Field label="click">{pick(click, setClick)}</Field>
        <Field label="hover">{pick(hover, setHover)}</Field>
        <Field label={`volume ${volume.toFixed(2)}`}>
          <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(+e.target.value)} />
        </Field>
        <Field label="muted"><input type="checkbox" checked={muted} onChange={(e) => setMuted(e.target.checked)} /></Field>
      </Controls>
    </Screen>
  );
}

function MarkerTextDemo() {
  const [kind, setKind] = useState<"underline" | "circle" | "highlight">("underline");
  const [run, setRun] = useState(0);
  return (
    <Screen className="items-center !justify-center !pb-0">
      <h2 key={`${kind}-${run}`} className="wide max-w-[16ch] text-center text-[clamp(2rem,6vw,5rem)] leading-[1.05]">
        Sample line with{" "}
        <MarkerText kind={kind} trigger="load" delay={0.3} color={kind === "highlight" ? "color-mix(in srgb, var(--accent) 45%, transparent)" : undefined}>
          one word
        </MarkerText>{" "}
        marked
      </h2>
      <Controls>
        <Field label="Kind">
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="bg-transparent">
            <option value="underline">underline</option>
            <option value="circle">circle</option>
            <option value="highlight">highlight</option>
          </select>
        </Field>
        <button type="button" className="border border-line px-3 py-2" onClick={() => setRun((n) => n + 1)}>
          Play again
        </button>
      </Controls>
    </Screen>
  );
}

function SplitFlapDemo() {
  const [run, setRun] = useState(0);
  const [tiles, setTiles] = useState(true);
  const cell = tiles ? "border border-line px-[0.18em] mx-[0.04em]" : "";
  return (
    <Screen className="items-center !justify-center !pb-0">
      <div key={`${run}-${tiles}`} className="grid gap-4 font-mono text-[clamp(1.25rem,4vw,3rem)] leading-none">
        <SplitFlap as="p" text="SAMPLE BOARD" trigger="load" cellClassName={cell} />
        <SplitFlap as="p" text="LINE TWO 0930" trigger="load" stagger={0.07} cellClassName={cell} />
      </div>
      <Controls>
        <Field label="tiles">
          <input type="checkbox" checked={tiles} onChange={(e) => setTiles(e.target.checked)} />
        </Field>
        <button type="button" className="border border-line px-3 py-2" onClick={() => setRun((n) => n + 1)}>
          Play again
        </button>
      </Controls>
    </Screen>
  );
}

const GRID_ITEMS = [1, 2, 3, 4, 5, 6].map((n) => ({
  src: `/video/placeholder-poster.jpg?n=${n}`,
  alt: `Sample picture ${n}`,
  width: 1280,
  height: 720,
  caption: n % 2 ? `Sample caption ${n}` : undefined,
}));

function LightboxGridDemo() {
  return (
    <Screen className="!justify-center !pb-0">
      <p className="label mb-6">Click a picture. Arrow keys step, Escape closes.</p>
      <LightboxGrid label="Sample pictures" items={GRID_ITEMS} thumbClassName="aspect-[4/3]" />
    </Screen>
  );
}

const INDEX_ITEMS = ["one", "two", "three", "four"].map((name) => ({ id: `index-${name}`, label: `Part ${name}` }));

function ScrollIndexDemo() {
  return (
    <>
      <ScrollIndex items={INDEX_ITEMS} />
      {INDEX_ITEMS.map((it) => (
        <section key={it.id} id={it.id} className="flex min-h-[90svh] flex-col justify-end border-b border-line px-5 pb-10 md:px-10">
          <h2 className="wide text-[clamp(2rem,6vw,5rem)] leading-none">Sample {it.label.toLowerCase()}</h2>
        </section>
      ))}
    </>
  );
}

export const demos: Record<string, ComponentType> = {
  "video-hero": VideoHeroDemo,
  "video-scrub": VideoScrubDemo,
  "smooth-scroll": SmoothScrollDemo,
  "pin-scrub": PinScrubDemo,
  "horizontal-track": HorizontalTrackDemo,
  "draw-path": DrawPathDemo,
  parallax: ParallaxDemo,
  "clip-reveal": ClipRevealDemo,
  "line-reveal": LineRevealDemo,
  magnetic: MagneticDemo,
  tilt: TiltDemo,
  "shader-hero": ShaderHeroDemo,
  "shard-scene": ShardSceneDemo,
  "char-reveal": CharRevealDemo,
  "scramble-text": ScrambleTextDemo,
  "morph-shape": MorphShapeDemo,
  "shader-fill": ShaderFillDemo,
  "glass-scene": GlassSceneDemo,
  "blob-hero": BlobHeroDemo,
  "work-grid": WorkGridDemo,
  "process-steps": ProcessStepsDemo,
  "pricing-tiers": PricingTiersDemo,
  "faq-list": FaqListDemo,
  "quote-block": QuoteBlockDemo,
  marquee: MarqueeDemo,
  "count-up": CountUpDemo,
  "stack-cards": StackCardsDemo,
  carousel: CarouselDemo,
  cursor: CursorDemo,
  "image-trail": ImageTrailDemo,
  sound: SoundDemo,
  "marker-text": MarkerTextDemo,
  "split-flap": SplitFlapDemo,
  "lightbox-grid": LightboxGridDemo,
  "scroll-index": ScrollIndexDemo,
};

export function Demo({ slug }: { slug: string }) {
  const D = demos[slug];
  return D ? <D /> : null;
}
