import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is personal to the signed-in member, so pages render per request.
  // Keep pages you've just seen (and the tabs, which are loaded in the background) on the phone
  // for a short while so going back and forth is instant. Any change you make clears this.
  // The service worker must never be cached, so updates reach phones right away
  async headers() {
    return [{ source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }, { key: 'Service-Worker-Allowed', value: '/' }] }]
  },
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
