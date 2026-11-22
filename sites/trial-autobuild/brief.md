# Brief: trial-autobuild

Made from the studio intake form on 2026-11-21. Edit freely.

Sentence: A small pottery studio site that lets you feel the clay before you book a class.

## Client
- Client name: Tidewater Ceramics
- Who they are: A two-person pottery studio in a coastal town.
- What they sell or do: Weekend wheel-throwing classes and a small run of handmade tableware.
- Who visits the site, and what should that visitor do next: Locals and weekend visitors. They should book a class.
- Contact address for the site: not set

## Look
- Three words for the feeling: quiet, tactile, warm
- Colours (ground, ink, accent): #0f0f0d, #eceae2, #ff5b24
- Typeface (display, body): not set, pick to fit the feeling
- Sites they like, and what exactly they like about each: not set
- What they do not want: not set

## Motion
- The one signature moment (the thing people will remember): A story told in a held section, one beat per scroll (PinScrub)
- Supporting motion (reveals, parallax, pointer): not set, pick to fit
- Blocks to use from the studio: not set, pick to fit
- New blocks this site needs: none yet.

## Content
- Pages: one page
- Copy: first draft written with the site, client to edit
- Photos and video: none supplied

## Handoff
- Domain: not set
- Who owns the Vercel project after launch: not set
- Launch date: not set

## Open items
- Contact address: `hello@tidewaterceramics.com` is a placeholder (brief had "not set"). Replace with the real inbox before launch.
- Typeface: chose Fraunces (display) + Inter (body) to fit "quiet, tactile, warm" — not confirmed by the client.
- Classes (names, schedule, price) are invented to fit the brief: Beginner Wheel (Saturday mornings), Weekend Intensive (Saturday + Sunday), Private Session (by arrangement). No prices are shown anywhere on the site — confirm real offerings, times, and prices, and how booking should actually work (the CTA is just a `mailto:` link right now, not a booking tool).
- Tableware list (mugs, bowls, plates, pitchers) is a guess at what "a small run of handmade tableware" covers. Confirm the real pieces.
- No photos or video were supplied, so the hero uses the generated shader gradient (`ShaderHero`) instead of real imagery, and the "tableware" section is text only, not a photo grid. Swap in real photos/video when the client has them — `ClipReveal` and the video blocks are built for that.
- The brief doesn't name the coastal town or give a street address, so the copy stays general ("down by the harbour"). Add the real town/address if the client wants it on the page.
- Domain, Vercel project owner, and launch date are still not set (see Handoff above).
- `npm run build` fails at the `/_global-error` prerender step with `TypeError: Cannot read properties of null (reading 'useContext')`. This is not caused by this site's code — it reproduces on the untouched starter template and on the unrelated `sites/sample` site too, so it looks like a pre-existing issue with this workspace's Next.js 16.4.6 install. `next build`'s own compile and TypeScript steps pass cleanly for this page; only that one internal prerender step fails. Worth a look at the shared `node_modules` outside this folder.
- Motion was not checked by eye in a browser (none available in this session) — check the hero shader, the four-beat process scroll, and the card tilt with motion on and with reduced motion on before shipping.
