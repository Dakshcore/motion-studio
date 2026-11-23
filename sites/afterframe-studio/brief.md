# Brief: afterframe-studio

Made on 2026-11-23 from the facts in sites/afterframe/brief.md (the owner's own brief). Edit freely.

Sentence: A studio site that sells motion websites by being one.

## Client
- Client name: Afterframe (a working name, the owner may change it)
- Who they are: a one-person studio that builds websites with motion.
- What they sell or do: custom sites with scroll, type, pointer and 3D motion, built and handed over.
- Who visits the site, and what should that visitor do next: founders and brand owners who want a site that stands out. They should send an email to start a project.
- Contact address for the site: [CLIENT: contact address for the site]

## Look
- Three words for the feeling: dark, cinematic, confident.
- Colours (ground, ink, accent): #0b0a09, #ece7dd, #ffab2e
- Typeface (display, body): Anton (tall poster capitals), Instrument Sans. JetBrains Mono for small labels.
- Sites they like, and what exactly they like about each: not set
- What they do not want: stock photos, fake client logos, invented numbers.

## Motion
- The one signature moment (the thing people will remember): a solid 3D form breaks into shards as you scroll, while the line "Most sites sit still" gives way to "Yours will move".
- Supporting motion (reveals, parallax, pointer): line reveals on headings, a dim shader behind the hero, a sideways track for what the studio builds, a magnetic contact button.
- Blocks to use from the studio: not set, pick to fit
- New blocks this site needs: none yet.

## Content
- Pages: one page
- Sections: process, pricing, faq
- Section notes: No client work or testimonials exist yet, so no work grid and no quote. Prices and timelines are not decided: use [CLIENT: ...] markers for them.
- Copy: first draft written with the site, owner to edit
- Photos and video: none supplied. No client work exists to show yet.

## Handoff
- Domain: not set
- Who owns the Vercel project after launch: the studio owner
- Launch date: not set

## Open items
- Contact address: the hero nav, the contact CTA and the footer line all read `[CLIENT: contact address for the site]`. The CTA link is a bare `mailto:` until this is filled in.
- Pricing: all three `PricingTiers` tiers carry `[CLIENT: price for this tier]` and `[CLIENT: typical timeline]`. The "Partner" tier also carries `[CLIENT: what ongoing work is included]`.
- FAQ: "How long does a build take?" and "What does it cost?" both carry a `[CLIENT: ...]` marker inside the answer instead of a number.
- Tier names ("Concept", "Full build", "Partner"), the process steps, the "four kinds of motion" copy and the FAQ questions are first-draft copy, not client facts — the owner should edit freely.
- No work section and no testimonial: the brief says no client work or testimonials exist yet, so `WorkGrid` and `QuoteBlock` were left out.
- No photos or video were supplied, so the page runs on colour, type and the `ShaderHero`/`ShardScene`/`ShaderFill` motion only.
- Motion was built and the build and lint both pass, but it was not checked in a browser (this build cannot open one) — the owner should look at it with motion on and with reduced motion on before anything is approved.
