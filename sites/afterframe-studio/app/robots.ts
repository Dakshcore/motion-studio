import type { MetadataRoute } from "next";
import site from "../site.config.json";

// Search engines are kept out until the site is published: "npm run publish" in
// motion-studio sets "indexable" in site.config.json. Do not edit this by hand.
export default function robots(): MetadataRoute.Robots {
  return { rules: site.indexable ? { userAgent: "*", allow: "/" } : { userAgent: "*", disallow: "/" } };
}
