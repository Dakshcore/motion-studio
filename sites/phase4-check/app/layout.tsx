import type { Metadata } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import { SmoothScroll } from "@/motion/SmoothScroll";
import site from "../site.config.json";
import "./globals.css";

// Typeface not set in the brief. Archivo (steady, wide, friendly grotesque) for display,
// JetBrains Mono for the small workshop-style labels — picked to fit "steady, clean, friendly".
const body = Archivo({ variable: "--font-body", subsets: ["latin"], axes: ["wdth"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", weight: ["400", "500"], subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Fixture Cycle Works",
  description: "Repairs and tune-ups for city bikes, done by hand by a two-person shop.",
  // Hidden from search engines until the site is published. See site.config.json.
  robots: site.indexable ? { index: true, follow: true } : { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${mono.variable}`}>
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
