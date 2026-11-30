import Link from "next/link";
import { ScrambleText } from "@/motion";

/* The links shared by every page. Each label scrambles on hover (ScrambleText). */

export const PAGES: Array<{ href: string; name: string; blocks: string }> = [
  { href: "/", name: "Home", blocks: "Scroll, type, pointer and section blocks" },
  { href: "/shaders", name: "Shaders", blocks: "ShaderFill, twelve kinds" },
  { href: "/glass", name: "Glass", blocks: "GlassScene" },
  { href: "/shards", name: "Shards", blocks: "ShardScene" },
  { href: "/blob", name: "Blob", blocks: "BlobHero and ImageTrail" },
  { href: "/video", name: "Video", blocks: "VideoHero and VideoScrub" },
  { href: "/contact", name: "Contact", blocks: "The contact form" },
];

export function SiteNav() {
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-line bg-ground/80 backdrop-blur">
      <nav aria-label="Pages" className="flex h-(--nav) items-center gap-1 overflow-x-auto px-3 md:px-8">
        <span className="label mr-4 hidden shrink-0 md:inline">Stress test</span>
        {PAGES.map((p) => (
          <Link
            key={p.href}
            href={p.href}
            className="inline-flex min-h-11 shrink-0 items-center px-3 font-mono text-[13px] uppercase tracking-[0.06em] hover:text-accent"
          >
            <ScrambleText text={p.name} trigger="hover" duration={0.5} />
          </Link>
        ))}
      </nav>
    </header>
  );
}
