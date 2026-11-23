# afterframe-studio

A Next.js site with motion blocks in `motion/`. It runs on its own; it does not need the studio.

    npm install
    npm run dev      # http://localhost:3403
    npm run build

## Publish

    npx vercel          # preview link (the very first deploy of a project goes live instead)
    npx vercel --prod   # live

## Where things are

- `brief.md`: what the client asked for.
- `app/globals.css`: colours and type. Change the tokens at the top.
- `app/page.tsx`: the page.
- `motion/`: the motion blocks. Each one turns itself off for visitors who ask for reduced motion.
