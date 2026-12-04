import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // WebTorrent pulls in native/optional Node modules; loading it through
  // Node's own resolver keeps it out of the bundler.
  serverExternalPackages: ["webtorrent"],
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    domains: [],
  },
  async headers() {
    return [
      {
        source: "/manifest.json",
        headers: [{ key: "Content-Type", value: "application/manifest+json" }],
      },
      {
        source: "/sw.js",
        headers: [{ key: "Service-Worker-Allowed", value: "/" }],
      },
    ];
  },
};

export default nextConfig;
