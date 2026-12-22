import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// proxy.ts lets this path through, or search engines would get the sign in page.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/studio", "/profile", "/api/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
