import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is personal to the signed-in member, so pages render per request.
  // Keep pages you've just seen (and the tabs, which are loaded in the background) on the phone
  // for a short while so going back and forth is instant. Any change you make clears this.
  experimental: {
    staleTimes: { dynamic: 60, static: 300 },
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
