import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/* A site that reads a content platform shows that platform's pictures. Their addresses come
   from site.config.json ("npm run platform" in the studio writes them), and from nowhere else. */
function platformPictures(): string {
  try {
    const site = JSON.parse(fs.readFileSync(path.join(process.cwd(), "site.config.json"), "utf8"));
    const from: string[] = [];
    // The platform's settings are under its own name: "wordpress" or "shopify".
    const settings = typeof site?.platform === "string" ? site[site.platform] : undefined;
    const url: unknown = settings?.url;
    if (typeof url === "string" && url) from.push(new URL(url).origin);
    const hosts: unknown = settings?.imageHosts;
    if (Array.isArray(hosts)) for (const host of hosts) if (typeof host === "string" && /^[a-z0-9.-]+$/i.test(host)) from.push(`https://${host}`);
    return from.map((address) => ` ${address}`).join("");
  } catch {
    return "";
  }
}

/* What the page may load, and from where. Everything is this site's own by default.
   A site that embeds a video player, a map or pictures from another address must add that
   address to the matching line here, and nothing wider. */
const csp = [
  "default-src 'self'",
  // Next.js writes small inline scripts into every page. Development also needs eval.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${platformPictures()}`,
  "media-src 'self' blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? " ws: wss:" : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
