/** The site's public address, for links that must be absolute: preview tags, robots.txt and the sitemap. */
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const SITE_URL = host ? `https://${host}` : "http://localhost:3000";

/** Where a session may come from, so that another site on our domain can't use one. Undefined outside Vercel: any. */
export const SESSION_ORIGINS = host ? [SITE_URL] : undefined;

/**
 * Who runs AdMuse, for /privacy and /terms. Public, on the site and in the repo.
 * npm run check:launch fails while a "TO FILL IN" is left.
 */
export const OPERATOR = {
  name: "[TO FILL IN: legal name]",
  email: "[TO FILL IN: contact address]",
  country: "[TO FILL IN: country]",
};

/** Change it with every change to the privacy policy or the terms. */
export const LEGAL_UPDATED = "22 December 2026";
