import { z } from "zod";

/*
  What the New client form may send. Three answers are required: the folder name, the one
  sentence, and the signature moment.

  Folder names are lowercase words joined by single hyphens, 40 characters at most. The same
  rule is in scripts/lib.mjs. Change both together.
*/
export const SITE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9]|node-modules|template|studio)$/;
const HEX = /^#[0-9a-f]{6}$/i;

export const validSiteName = (name: string) => name.length <= 40 && SITE_NAME.test(name) && !RESERVED.test(name);

const optional = z.string().max(600, "One of the answers is longer than 600 characters.").default("");
const colour = (which: string) => z.string().regex(HEX, `The ${which} colour is not a hex colour.`);

export const briefSchema = z.object({
  name: z
    .string()
    .min(1, "Give the site a folder name.")
    .max(40, "Folder name: 40 characters at most.")
    .regex(SITE_NAME, "Folder name: lowercase letters and numbers, with single hyphens between words. No spaces, dots or slashes.")
    .refine((name) => !RESERVED.test(name), "That folder name is reserved. Pick another."),
  sentence: z.string().min(1, "Write the one sentence that says what the site is.").max(300, "Keep the one sentence under 300 characters."),
  signature: z.string().min(1, "Describe the one signature moment.").max(300, "Keep the signature moment under 300 characters."),
  ground: colour("ground"),
  ink: colour("ink"),
  accent: colour("accent"),
  client: optional,
  who: optional,
  sells: optional,
  visitor: optional,
  contact: optional,
  feeling: optional,
  type: optional,
  likes: optional,
  avoid: optional,
  supporting: optional,
  pages: optional,
  sections: optional,
  sectionNotes: optional,
  copy: optional,
  media: optional,
  domain: optional,
  owner: optional,
  launch: optional,
  // A folder name in platforms/. new-site.mjs checks it is one this studio has.
  platform: z.string().regex(/^[a-z0-9-]{0,30}$/, "That platform is not valid.").default(""),
  autobuild: z.literal("on").optional(),
});

export type Brief = z.infer<typeof briefSchema>;

/*
  Facts only the client can give. When the form leaves one empty, the brief carries
  [CLIENT: <need>] in its place and placeholders.json lists it. Nothing fills it in.
*/
export const CLIENT_FACTS: Array<{ key: keyof Brief; need: string }> = [
  { key: "client", need: "client name" },
  { key: "who", need: "who the client is" },
  { key: "sells", need: "what the client sells or does" },
  { key: "visitor", need: "who visits the site and what they should do next" },
  { key: "contact", need: "contact address for the site" },
];
