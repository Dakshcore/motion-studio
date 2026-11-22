import type { Metadata } from "next";
import { Archivo, Fraunces, JetBrains_Mono } from "next/font/google";
import { SmoothScroll } from "@/motion/SmoothScroll";
import site from "../site.config.json";
import "./globals.css";

// Picked for the brief's "calm, tactile" feeling: a warm serif for display type, a plain grotesque for body.
const display = Fraunces({ variable: "--font-display-face", subsets: ["latin"], axes: ["opsz"] });
const body = Archivo({ variable: "--font-body", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", weight: ["400", "500"], subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Phase 3 Check — hand-bound notebooks",
  description: "Hand-bound notebooks, made to order.",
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
      </body>
    </html>
  );
}
