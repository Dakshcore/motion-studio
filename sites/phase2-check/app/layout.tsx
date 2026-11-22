import type { Metadata } from "next";
import { Fraunces, Newsreader, JetBrains_Mono } from "next/font/google";
import { SmoothScroll } from "@/motion/SmoothScroll";
import site from "../site.config.json";
import "./globals.css";

// Fraunces (display): a soft, slightly wonky serif built for letterpress-era warmth.
// Newsreader (body): a quiet reading serif. JetBrains Mono carries labels, like type-case codes.
const display = Fraunces({ variable: "--font-display", subsets: ["latin"], axes: ["opsz", "SOFT", "WONK"] });
const body = Newsreader({ variable: "--font-body", subsets: ["latin"], axes: ["opsz"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", weight: ["400", "500"], subsets: ["latin"] });

export const metadata: Metadata = {
  title: "phase2-check",
  description: "",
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
