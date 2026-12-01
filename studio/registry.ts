/*
  The list of motion blocks. One entry per file in /motion. The gallery, the block pages and
  the docs all read from here, so a new block is: the component, a demo, and one entry.
*/

export type Group = "Scroll" | "Type" | "Pointer" | "Shader" | "3D" | "Video" | "Section";

export type Block = {
  slug: string;
  name: string;
  group: Group;
  /** One plain sentence: what the visitor sees. */
  summary: string;
  /** When to reach for it on a client site. */
  useFor: string;
  usage: string;
  /** name, default, note */
  props: Array<[string, string, string]>;
};

export const groups: Group[] = ["Scroll", "Type", "Pointer", "Shader", "3D", "Video", "Section"];

export const blocks: Block[] = [
  {
    slug: "smooth-scroll",
    name: "SmoothScroll",
    group: "Scroll",
    summary: "The whole page glides instead of stepping.",
    useFor: "Every site. Mount it once in the root layout.",
    usage: `import { SmoothScroll } from "@/motion";

// app/layout.tsx, inside <body>
<SmoothScroll />`,
    props: [["lerp", "0.1", "Lower is floatier, higher is tighter."]],
  },
  {
    slug: "pin-scrub",
    name: "PinScrub",
    group: "Scroll",
    summary: "A section holds still while scroll drives one number from 0 to 1.",
    useFor: "The signature moment: a product turn, a counter, a step-by-step story.",
    usage: `import { PinScrub } from "@/motion";

<PinScrub length={2} className="h-[100svh]">
  {/* children read the number from CSS */}
  <div style={{ transform: "scaleX(var(--p))" }} />
</PinScrub>`,
    props: [
      ["length", "2", "Screen heights the section stays pinned."],
      ["onProgress", "none", "Callback with the number, for text readouts."],
      ["className", "none", "Give it a height, usually h-[100svh]."],
    ],
  },
  {
    slug: "horizontal-track",
    name: "HorizontalTrack",
    group: "Scroll",
    summary: "Scrolling down moves a row of panels sideways.",
    useFor: "Work samples, a process in steps, a gallery of rooms.",
    usage: `import { HorizontalTrack } from "@/motion";

<HorizontalTrack>
  <article className="w-[80vw] shrink-0">One</article>
  <article className="w-[80vw] shrink-0">Two</article>
</HorizontalTrack>`,
    props: [
      ["children", "required", "Panels. Each needs a width and shrink-0."],
      ["trackClassName", "none", "Classes for the moving row."],
    ],
  },
  {
    slug: "draw-path",
    name: "DrawPath",
    group: "Scroll",
    summary: "A line draws itself as it crosses the screen, with a dot on its tip.",
    useFor: "Routes, timelines, signatures, connecting two sections.",
    usage: `import { DrawPath } from "@/motion";

<DrawPath
  viewBox="0 0 1200 240"
  d="M 8 200 C 220 200, 260 40, 460 40 S 700 200, 900 150 S 1120 30, 1192 30"
/>`,
    props: [
      ["d", "required", "SVG path data, from Figma or by hand."],
      ["viewBox", "required", "The box the path was drawn in."],
      ["dot", "true", "Dot that rides the tip."],
      ["stroke / ghost / accent", "currentColor", "Line, faint track and dot colours."],
    ],
  },
  {
    slug: "parallax",
    name: "Parallax",
    group: "Scroll",
    summary: "A layer drifts slower or faster than the page, which reads as depth.",
    useFor: "Layered heroes, big background type, cut-out images.",
    usage: `import { Parallax } from "@/motion";

<Parallax speed={-0.3}>
  <img src="/layer.png" alt="" />
</Parallax>`,
    props: [["speed", "-0.2", "Drift as a share of the layer's height. Negative moves up."]],
  },
  {
    slug: "clip-reveal",
    name: "ClipReveal",
    group: "Scroll",
    summary: "An image is uncovered by a wipe while it settles from a slight zoom.",
    useFor: "Every large image or video. It makes plain media feel placed.",
    usage: `import { ClipReveal } from "@/motion";

<ClipReveal from="bottom" className="aspect-[4/5]">
  <img src="/photo.jpg" alt="..." className="h-full w-full object-cover" />
</ClipReveal>`,
    props: [
      ["from", "bottom", "Edge the wipe starts at: bottom, top, left, right."],
      ["duration", "1.2", "Seconds."],
    ],
  },
  {
    slug: "morph-shape",
    name: "MorphShape",
    group: "Scroll",
    summary: "One SVG shape turns into the next.",
    useFor: "A logo mark or icon that changes with the story.",
    usage: `import { MorphShape } from "@/motion";

<MorphShape shapes={[circle, square, star]} mode="scrub" className="size-64 text-accent" />`,
    props: [
      ["shapes", "required", "Two or more path d strings in the same viewBox."],
      ["viewBox", "0 0 100 100", "The box the paths are drawn in."],
      ["mode", "scrub", "scrub follows scroll, loop cycles."],
      ["duration", "1.4", "Seconds per shape in loop mode."],
      ["fill", "currentColor", "Fill colour."],
      ["stroke", "none", "Outline colour."],
      ["label", "none", "Describe the picture if it carries meaning."],
    ],
  },
  {
    slug: "line-reveal",
    name: "LineReveal",
    group: "Type",
    summary: "Text rises line by line out of a mask.",
    useFor: "Headlines and short paragraphs. Not long body text.",
    usage: `import { LineReveal } from "@/motion";

<LineReveal as="h1" trigger="load">One value moves the whole page.</LineReveal>
<LineReveal>Paragraphs reveal when they scroll into view.</LineReveal>`,
    props: [
      ["as", "p", "Tag to render. Keep headings as headings."],
      ["trigger", "scroll", "scroll or load."],
      ["duration", "0.6", "Seconds per line."],
      ["stagger", "0.1", "Seconds between lines."],
      ["delay", "0", "Seconds before the first line."],
    ],
  },
  {
    slug: "marker-text",
    name: "MarkerText",
    group: "Type",
    summary: "A hand-drawn underline, loop or highlighter band draws in on a word.",
    useFor: "One word or short phrase in a headline that carries the point. Once or twice a page, not on every heading.",
    usage: `import { MarkerText } from "@/motion";

<h2>Roasted <MarkerText kind="circle">in house</MarkerText> every week.</h2>`,
    props: [
      ["children", "required", "The word or short phrase."],
      ["kind", "underline", "underline, circle or highlight."],
      ["color", "var(--accent)", "Any CSS colour. For highlight pick one the text still reads on."],
      ["strokeWidth", "2", "Line thickness in px, for underline and circle."],
      ["trigger", "scroll", "scroll or load."],
      ["duration", "0.7", "Seconds the mark takes to draw."],
      ["delay", "0", "Seconds before it starts."],
    ],
  },
  {
    slug: "split-flap",
    name: "SplitFlap",
    group: "Type",
    summary: "Text flips into place character by character, like a departure board.",
    useFor: "A short line that reads like a board: the special of the day, opening hours, a date. A monospace or wide face. Not a paragraph.",
    usage: `import { SplitFlap } from "@/motion";

<SplitFlap as="p" text="OPEN 7 TO 4" cellClassName="border border-line px-[0.18em] mx-[0.04em]" className="font-mono" />`,
    props: [
      ["text", "required", "The final text. Plain text."],
      ["as", "span", "Tag to render."],
      ["chars", "A to Z, 0 to 9", "Characters a cell flips through."],
      ["flips", "6", "Characters shown before the final one."],
      ["flipDuration", "0.09", "Seconds for one flip."],
      ["stagger", "0.05", "Seconds between cells."],
      ["trigger", "scroll", "scroll or load."],
      ["cellClassName", "none", "Classes for each cell, such as a border to make tiles."],
    ],
  },
  {
    slug: "char-reveal",
    name: "CharReveal",
    group: "Type",
    summary: "A headline whose letters rise one by one out of a mask.",
    useFor: "One short line of display type. Use LineReveal for paragraphs.",
    usage: `import { CharReveal } from "@/motion";

<CharReveal as="h1" trigger="load">Letter by letter</CharReveal>
<CharReveal trigger="scrub" from="center">Tied to the scroll</CharReveal>`,
    props: [
      ["as", "h2", "Tag to render."],
      ["trigger", "scroll", "scroll, load or scrub."],
      ["from", "start", "start, center, end or random."],
      ["duration", "0.8", "Seconds per letter."],
      ["stagger", "0.03", "Seconds between letters."],
      ["delay", "0", "Seconds before the first letter."],
    ],
  },
  {
    slug: "scramble-text",
    name: "ScrambleText",
    group: "Type",
    summary: "Text settles out of random characters, left to right.",
    useFor: "Short labels, numbers and nav links in a monospace or wide face.",
    usage: `import { ScrambleText } from "@/motion";

<ScrambleText as="p" text="Index 01 / Studio" trigger="load" />
<ScrambleText text="Contact" trigger="hover" />`,
    props: [
      ["text", "required", "The final text. Plain text only."],
      ["as", "span", "Tag to render."],
      ["trigger", "scroll", "scroll, load or hover."],
      ["chars", "upperCase", "Characters used while it settles, e.g. 01."],
      ["duration", "1.2", "Seconds."],
      ["delay", "0", "Seconds before it starts."],
    ],
  },
  {
    slug: "magnetic",
    name: "Magnetic",
    group: "Pointer",
    summary: "A button leans toward the pointer and springs back.",
    useFor: "The one main call to action. Not every link.",
    usage: `import { Magnetic } from "@/motion";

<Magnetic>
  <a href="/contact">Start a project</a>
</Magnetic>`,
    props: [
      ["strength", "0.35", "Share of the pointer offset the child follows."],
      ["className", "inline-block p-3", "Hit area around the child."],
    ],
  },
  {
    slug: "tilt",
    name: "Tilt",
    group: "Pointer",
    summary: "A card tilts in 3D toward the pointer.",
    useFor: "Product cards, posters, anything that should feel like an object.",
    usage: `import { Tilt } from "@/motion";

<Tilt max={10}>
  <article>...</article>
</Tilt>`,
    props: [["max", "10", "Largest tilt in degrees."]],
  },
  {
    slug: "shader-fill",
    name: "ShaderFill",
    group: "Shader",
    summary: "A shader background in fifteen looks: colour mesh, grainy or dithered gradient, dot grid, lines, cells, liquid metal, paper, water, fluted glass, halftone and more.",
    useFor: "A hero or section background that must stay light. No 3D engine is loaded.",
    usage: `import { ShaderFill } from "@/motion";

<section className="relative h-[100svh]">
  <ShaderFill kind="mesh" colors={["#0f0f0d", "#ff5b24", "#eceae2"]} />
  <h1 className="relative">Real HTML on top</h1>
</section>`,
    props: [
      ["kind", "mesh", "From colours alone: mesh, grain, rays, smoke, dither, dots, lines, cells, warp, metal, paper, water. Need an image: fluted, halftone, thermal."],
      ["image", "none", "A picture for fluted, halftone and thermal (thermal wants a logo or simple shape on a clear background). paper, water and metal filter it when given (metal wants a logo too). Never invent one: a missing picture is a [CLIENT: ...] marker and another kind."],
      ["colors", "ground, main, highlight", "Three hex colours from the brief."],
      ["speed", "1", "Drift speed."],
      ["className", "absolute inset-0", "Size and position."],
    ],
  },
  {
    slug: "shader-hero",
    name: "ShaderHero",
    group: "3D",
    summary: "A flowing gradient drawn by a shader, pushed by the pointer and shifted by scroll.",
    useFor: "A hero background when the client has no strong photography.",
    usage: `import { ShaderHero } from "@/motion/ShaderHero";

<section className="relative h-[100svh]">
  <ShaderHero colors={["#0f0f0d", "#ff5b24", "#eceae2"]} />
  <h1 className="relative">Real HTML on top</h1>
</section>`,
    props: [
      ["colors", "ground, main, highlight", "Three hex colours from the brief."],
      ["speed", "1", "Flow speed."],
      ["grain", "0.06", "Film grain, 0 to about 0.15."],
      ["className", "absolute inset-0", "Size and position."],
    ],
  },
  {
    slug: "shard-scene",
    name: "ShardScene",
    group: "3D",
    summary: "A 3D sculpture breaks into shards as you scroll, and the camera follows the pointer.",
    useFor: "The signature moment of a brand or product site. One per site.",
    usage: `import { ShardScene } from "@/motion/ShardScene";

<ShardScene
  lines={["Most sites sit still.", "Yours will move."]}
  length={2}
  color="#eceae2"
  accent="#ff5b24"
/>`,
    props: [
      ["length", "2", "Screen heights the scene is held."],
      ["color", "#eceae2", "Body colour."],
      ["accent", "#ff5b24", "Rim light and highlighted shards."],
      ["assemble", "false", "Start blown apart and come together."],
      ["lines", "none", "Two lines over the object. The first gives way to the second as scroll goes 0 to 1. Under reduced motion both show, stacked."],
      ["linesClassName", "none", "Classes added to both lines (size, case)."],
      ["children", "none", "HTML overlay. Reads progress from --p. Can be used with lines."],
    ],
  },
  {
    slug: "glass-scene",
    name: "GlassScene",
    group: "3D",
    summary: "A piece of glass bends the light behind it and turns as you scroll.",
    useFor: "The signature moment for a premium product or studio. Use once.",
    usage: `import { GlassScene } from "@/motion/GlassScene";

<GlassScene length={2} shape="knot" ground="#0f0f0d" accent="#ff5b24">
  <h2 style={{ opacity: "calc(1 - var(--p))" }}>HTML on top reads --p</h2>
</GlassScene>`,
    props: [
      ["length", "2", "Scroll distance held, in screen heights."],
      ["shape", "knot", "knot, ring, gem or orb."],
      ["ground", "#0f0f0d", "Scene background. Use the site ground colour."],
      ["tint", "#ffffff", "Tint of the glass."],
      ["accent", "#ff5b24", "Glowing bars and one studio light."],
    ],
  },
  {
    slug: "blob-hero",
    name: "BlobHero",
    group: "3D",
    summary: "A soft lit body whose surface slowly moves. The pointer turns it.",
    useFor: "A hero centrepiece when the client has no product shot.",
    usage: `import { BlobHero } from "@/motion/BlobHero";

<section className="relative h-[100svh]">
  <BlobHero color="#eceae2" accent="#ff5b24" />
  <h1 className="relative">Real HTML on top</h1>
</section>`,
    props: [
      ["color", "#eceae2", "Body colour."],
      ["accent", "#ff5b24", "Colour of the side light."],
      ["amount", "0.3", "How far the surface moves, 0 to about 0.6."],
      ["speed", "1", "Drift speed."],
      ["className", "absolute inset-0", "Size and position."],
    ],
  },
  {
    slug: "video-hero",
    name: "VideoHero",
    group: "Video",
    summary: "A silent video loops behind the hero text.",
    useFor: "A hero background made with the video generator. Plays only while on screen.",
    usage: `import { VideoHero } from "@/motion";

<section className="relative h-[100svh] overflow-hidden">
  <VideoHero src="/video/hero.mp4" poster="/video/hero.jpg" />
  <h1 className="relative">Real HTML on top</h1>
</section>`,
    props: [
      ["src", "required", "MP4, a clean loop, no sound. See the video spec in the file."],
      ["poster", "required", "Still image. Shown while loading and under reduced motion."],
      ["webm", "none", "Optional WebM version, tried first."],
      ["crossfade", "0", "Seconds of dissolve from the end into the start, for a clip that does not loop cleanly. 1 is a good start."],
      ["className", "absolute inset-0", "Size and position."],
    ],
  },
  {
    slug: "video-scrub",
    name: "VideoScrub",
    group: "Video",
    summary: "The scroll plays a video forward and back while the section is held.",
    useFor: "A generated camera move or product reveal as the signature moment.",
    usage: `import { VideoScrub } from "@/motion";

<VideoScrub src="/video/reveal.mp4" poster="/video/reveal.jpg" length={3}>
  <h2 style={{ opacity: "calc(var(--p) * 2 - 1)" }}>Arrives late</h2>
</VideoScrub>`,
    props: [
      ["src", "required", "MP4 with every frame a keyframe (ffmpeg -g 1). See the file."],
      ["poster", "required", "Still image. Shown while loading and under reduced motion."],
      ["length", "3", "Screen heights the video is held."],
      ["children", "none", "HTML overlay. Reads progress from --p."],
    ],
  },
  {
    slug: "work-grid",
    name: "WorkGrid",
    group: "Section",
    summary: "Case studies in a grid. The cards rise in one after another.",
    useFor: "The work section. An item with no image is a plain bordered panel, never a fake picture.",
    usage: `import { WorkGrid } from "@/motion";

<WorkGrid
  label="Work"
  heading="Recent projects"
  items={[{ title: "Project", client: "Client", summary: "One-line result.", image: "/work/one.jpg", href: "/work/one" }]}
/>`,
    props: [
      ["items", "required", "Array of { title, client?, summary?, image?, href? }."],
      ["heading", "none", "Section heading."],
      ["label", "none", "Small label above the heading."],
      ["className", "none", "Classes for the section."],
    ],
  },
  {
    slug: "process-steps",
    name: "ProcessSteps",
    group: "Section",
    summary: "Numbered steps. A line draws down the side as you scroll.",
    useFor: "How the client works, from first call to hand-over.",
    usage: `import { ProcessSteps } from "@/motion";

<ProcessSteps
  label="Process"
  heading="How it works"
  steps={[{ title: "Step title", text: "One or two sentences." }]}
/>`,
    props: [
      ["steps", "required", "Array of { title, text }."],
      ["heading", "none", "Section heading."],
      ["label", "none", "Small label above the heading."],
      ["className", "none", "Classes for the section."],
    ],
  },
  {
    slug: "pricing-tiers",
    name: "PricingTiers",
    group: "Section",
    summary: "Pricing tiers side by side, with the featured one outlined.",
    useFor: "Packages and prices. Only with prices the client has given.",
    usage: `import { PricingTiers } from "@/motion";

<PricingTiers
  heading="Pricing"
  tiers={[{ name: "Tier", price: "$0", note: "per month", includes: ["One thing"], cta: { label: "Start", href: "/contact" }, featured: true }]}
/>`,
    props: [
      ["tiers", "required", "Array of { name, price, note?, includes, cta?, featured? }."],
      ["heading", "none", "Section heading."],
      ["label", "none", "Small label above the heading."],
      ["className", "none", "Classes for the section."],
    ],
  },
  {
    slug: "faq-list",
    name: "FaqList",
    group: "Section",
    summary: "Questions that open to show the answer.",
    useFor: "Common questions. Native details elements: it works without JavaScript and every answer is in the page for search engines.",
    usage: `import { FaqList } from "@/motion";

<FaqList heading="Questions" items={[{ q: "A question?", a: "The answer." }]} />`,
    props: [
      ["items", "required", "Array of { q, a }."],
      ["heading", "none", "Section heading."],
      ["label", "none", "Small label above the heading."],
      ["className", "none", "Classes for the section."],
    ],
  },
  {
    slug: "quote-block",
    name: "QuoteBlock",
    group: "Section",
    summary: "A testimonial. The quote rises line by line.",
    useFor: "One real quote from a named person. Never an invented one.",
    usage: `import { QuoteBlock } from "@/motion";

<QuoteBlock quote="What they said." name="Name" role="Role, company" />`,
    props: [
      ["quote", "required", "The quote."],
      ["name", "required", "Who said it."],
      ["role", "none", "Their role and company."],
      ["heading", "none", "Section heading."],
      ["label", "none", "Small label above the heading."],
      ["className", "none", "Classes for the section."],
    ],
  },
  {
    slug: "marquee",
    name: "Marquee",
    group: "Scroll",
    summary: "A row of logos or words loops sideways for ever.",
    useFor: "A client logo strip, a list of services or press names under the hero. Only real names the client supplied.",
    usage: `import { Marquee } from "@/motion";

<Marquee speed={60} gap="3rem">
  <span>Service one</span>
  <span>Service two</span>
  <span>Service three</span>
</Marquee>`,
    props: [
      ["speed", "60", "Pixels per second."],
      ["direction", "left", "left or right."],
      ["gap", "3rem", "Space between items, any CSS length."],
      ["pauseOnHover", "true", "Slows to a stop under the pointer."],
      ["scrollBoost", "0", "How much faster it runs while the page scrolls. 0 is off."],
      ["className", "none", "Extra classes for the outer box, such as a text size."],
    ],
  },
  {
    slug: "count-up",
    name: "CountUp",
    group: "Scroll",
    summary: "A number counts up once when it scrolls into view.",
    useFor: "Results and proof: clients served, years open, a percentage. Only a number the client gave. Never an invented one.",
    usage: `import { CountUp } from "@/motion";

<CountUp value={1200} suffix="+" className="text-6xl" />`,
    props: [
      ["value", "required", "The number it ends on."],
      ["from", "0", "The number it starts from."],
      ["decimals", "0", "Digits after the decimal point."],
      ["prefix", "none", "Text before the number, such as $."],
      ["suffix", "none", "Text after the number, such as % or k."],
      ["duration", "1.6", "Seconds the count takes."],
      ["locale", "en-US", "Digit grouping and decimal mark."],
      ["className", "none", "Extra classes, such as a text size."],
    ],
  },
  {
    slug: "stack-cards",
    name: "StackCards",
    group: "Scroll",
    summary: "Cards pile up as you scroll: each one sticks and the next slides over it while the covered card shrinks and dims.",
    useFor: "Services, case studies, steps or principles that read best one after another. Sticky positioning does the pinning, so the stack holds without JavaScript.",
    usage: `import { StackCards } from "@/motion";

<StackCards top="12vh" offset={24} scale={0.06}>
  <article className="bg-ground border border-line p-8">One</article>
  <article className="bg-ground border border-line p-8">Two</article>
  <article className="bg-ground border border-line p-8">Three</article>
</StackCards>`,
    props: [
      ["children", "required", "The cards. Each direct child is one card. Give each an opaque background."],
      ["offset", "24", "Pixels each card sits below the last once stacked."],
      ["scale", "0.06", "How much a covered card shrinks."],
      ["top", "12vh", "CSS length where the first card sticks."],
      ["className", "none", "Classes for the list."],
    ],
  },
  {
    slug: "carousel",
    name: "Carousel",
    group: "Scroll",
    summary: "A row of slides you swipe, drag or step through with buttons and arrow keys.",
    useFor: "Testimonials, work samples or product shots where a visitor browses sideways. It is a native scroll box with snap, so touch works without JavaScript.",
    usage: `import { Carousel } from "@/motion";

<Carousel label="Recent work" slideClassName="w-[80%] md:w-[40%]" gap="1rem">
  <article>One</article>
  <article>Two</article>
  <article>Three</article>
</Carousel>`,
    props: [
      ["children", "required", "The slides. Each direct child is one slide."],
      ["label", "required", "Accessible name for the carousel."],
      ["slideClassName", "w-[80%] md:w-[40%]", "Classes that set the width of a slide."],
      ["gap", "1rem", "CSS length between slides."],
      ["controls", "true", "Show previous and next buttons and the position readout."],
      ["className", "none", "Classes for the outer region."],
    ],
  },
  {
    slug: "cursor",
    name: "Cursor",
    group: "Pointer",
    summary: "A custom pointer follows the mouse and grows over links.",
    useFor: "Studio, portfolio and brand sites on desktop. Not for shops or forms-heavy sites. Mount it once per page.",
    usage: `import { Cursor } from "@/motion";

// once, in the page or layout
<Cursor variant="ring" hideNative />

<a href="/work" data-cursor="View">Selected work</a>`,
    props: [
      ["variant", "ring", "dot, ring or spotlight."],
      ["color", "currentColor", "Any CSS colour."],
      ["size", "28", "Width in px. The spotlight is ten times this."],
      ["hideNative", "false", "Hide the system pointer while it is active."],
      ["className", "none", "Extra classes for the cursor element."],
    ],
  },
  {
    slug: "lightbox-grid",
    name: "LightboxGrid",
    group: "Section",
    summary: "A grid of pictures. A click opens one full size, with previous, next and close.",
    useFor: "A gallery of the client's own photographs: the room, the food, finished work. Never stock or generated pictures passed off as theirs.",
    usage: `import { LightboxGrid } from "@/motion";

<LightboxGrid
  label="Photos of the cafe"
  items={[
    { src: "/photos/bar.jpg", alt: "The bar at opening time", width: 1200, height: 1500 },
    { src: "/photos/door.jpg", alt: "The front door", width: 1200, height: 1500, caption: "The door on Mill Street" },
  ]}
/>`,
    props: [
      ["items", "required", "src, alt, width, height, and optionally full (a larger file) and caption."],
      ["label", "required", "Accessible name for the full view."],
      ["gridClassName", "grid grid-cols-2 gap-3 md:grid-cols-3", "Columns and gaps."],
      ["thumbClassName", "aspect-[4/5]", "Shape of each grid picture."],
    ],
  },
  {
    slug: "scroll-index",
    name: "ScrollIndex",
    group: "Scroll",
    summary: "A rail of ticks at the edge of a long page. The current section's tick is longer and shows its name.",
    useFor: "A long page with four or more named sections. Wide screens only by default. Each section needs an id.",
    usage: `import { ScrollIndex } from "@/motion";

<ScrollIndex
  items={[
    { id: "menu", label: "Menu" },
    { id: "visit", label: "Visit" },
  ]}
/>`,
    props: [
      ["items", "required", "id and label per section."],
      ["label", "On this page", "Accessible name for the rail."],
      ["line", "0.4", "How far down the screen a section must reach to be current, 0 to 1."],
      ["className", "fixed, right edge, lg and up", "Where the rail sits and its text colour."],
    ],
  },
  {
    slug: "image-trail",
    name: "ImageTrail",
    group: "Pointer",
    summary: "Pictures appear along the pointer path and fade away.",
    useFor: "A creative or portfolio hero where the pictures are the point. Needs real pictures from the client.",
    usage: `import { ImageTrail } from "@/motion";

<ImageTrail images={["/a.jpg", "/b.jpg", "/c.jpg"]} className="h-[100svh]">
  <h1>Studio name</h1>
</ImageTrail>`,
    props: [
      ["images", "required", "List of picture sources."],
      ["size", "180", "Picture width in px."],
      ["every", "90", "Pointer travel in px between pictures."],
      ["life", "0.9", "Seconds before a picture is gone."],
      ["className", "none", "Give it a height."],
    ],
  },
  {
    slug: "sound",
    name: "Sound",
    group: "Pointer",
    summary: "A short interface sound when a button is clicked or hovered.",
    useFor: "A playful or game-like brand that asked for sound. Leave it out by default: most sites should be silent. Give visitors a mute switch if more than one or two controls use it.",
    usage: `import { Sound } from "@/motion";

// copy the files you use from the studio's public/sounds/ui into the site's public/sounds/ui
<Sound click="/sounds/ui/click1.ogg" hover="/sounds/ui/rollover1.ogg">
  <button>Start</button>
</Sound>`,
    props: [
      ["children", "required", "One button or link."],
      ["click", "none", "Sound file played on click."],
      ["hover", "none", "Sound file played when a mouse enters. Never on touch."],
      ["volume", "0.25", "Loudness from 0 to 1."],
      ["muted", "false", "Silences it, for a site-wide mute switch."],
      ["className", "inline-block", "Classes for the wrapper."],
    ],
  },
];

export const getBlock = (slug: string) => blocks.find((b) => b.slug === slug);
