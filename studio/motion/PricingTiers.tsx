"use client";

import { gsap, useMotion } from "./core";

type Tier = {
  name: string;
  price: string;
  note?: string;
  includes: string[];
  cta?: { label: string; href: string };
  featured?: boolean;
};

type Props = {
  tiers: Tier[];
  heading?: string;
  /** Small label above the heading. */
  label?: string;
  className?: string;
};

/* Pricing tiers side by side. They rise in with a stagger. The featured tier has an accent border. */
export function PricingTiers({ tiers, heading, label, className = "" }: Props) {
  const ref = useMotion<HTMLElement>(({ root, motion }) => {
    if (!motion) return;
    gsap.from(root.querySelectorAll("[data-tier]"), {
      y: 48,
      opacity: 0,
      duration: 0.9,
      stagger: 0.12,
      ease: "expo.out",
      clearProps: "transform,opacity",
      scrollTrigger: { trigger: root.querySelector("[data-tiers]"), start: "top 85%", once: true },
    });
  });

  return (
    <section ref={ref} data-block="PricingTiers" className={`px-5 py-24 md:px-10 md:py-32 ${className}`}>
      {(label || heading) && (
        <header className="mb-12 flex flex-col gap-4 md:mb-16" data-final>
          {label && <span className="label">{label}</span>}
          {heading && <h2 className="display max-w-[20ch] text-[clamp(2rem,5vw,4rem)] leading-[0.95] text-balance break-words">{heading}</h2>}
        </header>
      )}
      <ul data-tiers className="grid gap-6 md:grid-cols-2 lg:grid-cols-3" data-final>
        {tiers.map((tier) => (
          <li
            key={tier.name}
            data-tier
            className={`flex min-w-0 flex-col gap-6 border p-6 md:p-8 ${tier.featured ? "border-accent" : "border-line"}`}
          >
            <div className="flex flex-col gap-2">
              <span className="label">{tier.name}</span>
              <p className="display text-[clamp(2rem,4vw,3rem)] leading-none break-words">{tier.price}</p>
              {tier.note && <p className="text-muted">{tier.note}</p>}
            </div>
            <ul className="flex flex-1 flex-col gap-2 border-t border-line pt-6 leading-[1.45]">
              {tier.includes.map((line) => (
                <li key={line} className="flex gap-3">
                  <span className="text-accent" aria-hidden="true">+</span>
                  <span className="min-w-0 break-words">{line}</span>
                </li>
              ))}
            </ul>
            {tier.cta && (
              <a
                href={tier.cta.href}
                className={`border px-5 py-3 text-center transition-colors ${tier.featured ? "border-accent bg-accent text-ground" : "border-line hover:border-accent"}`}
              >
                {tier.cta.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
