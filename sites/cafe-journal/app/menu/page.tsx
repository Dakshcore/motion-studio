import type { Metadata } from "next";
import { LineReveal } from "@/motion";

export const metadata: Metadata = { title: "Menu" };

/* The menu as set type. Each section is the client's: its name, its items and its prices. */
const sections = [
  { name: "[CLIENT: name of menu section one]", items: "[CLIENT: items and prices of menu section one]" },
  { name: "[CLIENT: name of menu section two]", items: "[CLIENT: items and prices of menu section two]" },
  { name: "[CLIENT: name of menu section three]", items: "[CLIENT: items and prices of menu section three]" },
];

export default function Menu() {
  return (
    <main id="content" className="px-5 pt-16 pb-24 md:px-10 md:pt-24 md:pb-40">
      <LineReveal as="h1" trigger="load" className="display text-[clamp(3rem,11vw,10rem)] leading-[0.9]">
        Menu
      </LineReveal>
      <p className="mt-6 max-w-[48ch]">[CLIENT: one line about the menu, such as when it changes]</p>

      <div className="mt-16 border-t border-ink md:mt-24">
        {sections.map((section, i) => (
          <section key={section.name} className="grid gap-4 border-b border-line py-10 md:grid-cols-[6rem_minmax(0,5fr)_minmax(0,6fr)] md:gap-10 md:py-14">
            <p className="label">{String(i + 1).padStart(2, "0")}</p>
            <h2 className="display text-[clamp(1.6rem,3.4vw,3rem)] leading-[1.05]">{section.name}</h2>
            <p className="max-w-[48ch] font-mono text-[15px] leading-[1.9]">{section.items}</p>
          </section>
        ))}
      </div>

      <p className="label mt-10">[CLIENT: allergy and dietary note]</p>
    </main>
  );
}
