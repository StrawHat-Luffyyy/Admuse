import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** The public pages worth finding. proxy.ts lets this path through. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/` }, { url: `${SITE_URL}/pricing` }];
}
