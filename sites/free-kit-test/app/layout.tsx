import type { Metadata } from "next";
import { Fraunces, Geist_Mono, Inter } from "next/font/google";
import { SmoothScroll } from "@/motion/SmoothScroll";
import { PreviewComments } from "@/motion/preview-comments";
import site from "../site.config.json";
import "./globals.css";

// Pairing from studio/fonts.json: Fraunces (display), Inter (body), Geist Mono (labels).
const display = Fraunces({ variable: "--font-display", subsets: ["latin"], axes: ["opsz", "SOFT"] });
const body = Inter({ variable: "--font-body", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-mono-face", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Free kit test",
  description: "An internal test page for the studio's free fonts, icons, blocks and sounds.",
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
        {children}
        <SmoothScroll />
        {/* The client's comment widget, on a preview deploy only. See npm run preview. */}
        {site.comments ? <PreviewComments site="free-kit-test" /> : null}
      </body>
    </html>
  );
}
