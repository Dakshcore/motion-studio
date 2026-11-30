import type { Metadata } from "next";
import { Hanken_Grotesk, JetBrains_Mono, Unbounded } from "next/font/google";
import { SmoothScroll } from "@/motion/SmoothScroll";
import { Cursor } from "@/motion/Cursor";
import { PreviewComments } from "@/motion/preview-comments";
import { SiteNav } from "@/components/SiteNav";
import site from "../site.config.json";
import "./globals.css";

// Pairing from studio/fonts.json: Unbounded (display), Hanken Grotesk (body). JetBrains Mono for labels.
const display = Unbounded({ variable: "--font-display", subsets: ["latin"] });
const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", weight: ["400", "500"], subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Stress test", template: "%s | Stress test" },
  description: "An internal test site that runs every motion block in the studio across seven pages.",
  // Hidden from search engines until the site is published. See site.config.json.
  robots: site.indexable ? { index: true, follow: true } : { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body className="grain min-h-[100dvh]">
        <noscript>
          <style>{"[data-reveal]{visibility:visible!important}"}</style>
        </noscript>
        <SiteNav />
        {children}
        <SmoothScroll />
        <Cursor variant="ring" color="var(--accent)" />
        {/* The client's comment widget, on a preview deploy only. See npm run preview. */}
        {site.comments ? <PreviewComments site="stress-test" /> : null}
      </body>
    </html>
  );
}
