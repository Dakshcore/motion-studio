import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist_Mono, Newsreader } from "next/font/google";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteNav } from "@/components/SiteNav";
import { SmoothScroll } from "@/motion/SmoothScroll";
import { PreviewComments } from "@/motion/preview-comments";
import site from "../site.config.json";
import "./globals.css";

// The three faces named in the "Design direction" section of brief.md.
const display = Bricolage_Grotesque({ variable: "--font-display-face", subsets: ["latin"], axes: ["opsz", "wdth"] });
const body = Newsreader({ variable: "--font-body", subsets: ["latin"], axes: ["opsz"], style: ["normal", "italic"] });
const mono = Geist_Mono({ variable: "--font-mono-face", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "[CLIENT: cafe name]", template: "%s | [CLIENT: cafe name]" },
  description: "[CLIENT: one sentence about the cafe for search results]",
  // Hidden from search engines until the site is published. See site.config.json.
  robots: site.indexable ? { index: true, follow: true } : { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body className="min-h-[100dvh]">
        <noscript>
          <style>{"[data-reveal]{visibility:visible!important}"}</style>
        </noscript>
        <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:bg-ink focus:px-4 focus:py-3 focus:text-ground">
          Skip to the content
        </a>
        <SiteNav />
        {children}
        <SiteFooter />
        <SmoothScroll />
        {/* The client's comment widget, on a preview deploy only. See npm run preview. */}
        {site.comments ? <PreviewComments site="cafe-client" /> : null}
      </body>
    </html>
  );
}
