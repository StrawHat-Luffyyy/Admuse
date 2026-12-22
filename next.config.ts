import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  headers: () => [
    {
      source: "/:path*",
      headers: [
        // Nobody may show AdMuse inside their own page, where a click could be tricked.
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        // Other sites learn only the domain a visitor came from, never which chat.
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
  // Clerk's profile pictures.
  images: { remotePatterns: [{ protocol: "https", hostname: "img.clerk.com" }] },
  cacheComponents: true,
  partialPrefetching: true,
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
