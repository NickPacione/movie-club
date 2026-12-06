import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is personal to the signed-in member, so pages render per request.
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
