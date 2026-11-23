import type { Metadata } from "next";
import { Anton, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { SmoothScroll } from "@/motion/SmoothScroll";
import { PreviewComments } from "@/motion/preview-comments";
import site from "../site.config.json";
import "./globals.css";

const display = Anton({ variable: "--font-display-face", weight: "400", subsets: ["latin"] });
const body = Instrument_Sans({ variable: "--font-body", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", weight: ["400", "500"], subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Afterframe | Websites that move",
  description: "A one-person studio that builds websites with scroll, type, pointer and 3D motion.",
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
        {site.comments ? <PreviewComments site="afterframe-studio" /> : null}
      </body>
    </html>
  );
}
