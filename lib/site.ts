/** The site's public address, for links that must be absolute: preview tags, robots.txt and the sitemap. */
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const SITE_URL = host ? `https://${host}` : "http://localhost:3000";
