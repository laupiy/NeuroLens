import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The browser only talks to Next.js, so the backend needs no CORS setup.
  rewrites: async () => [
    { source: "/api/:path*", destination: "http://127.0.0.1:8000/api/:path*" },
  ],
  // Loading the YOLO model on the first request can exceed the 30 s default.
  // Video uploads reach 200 MB; past this limit Next.js cuts the body and the request hangs.
  experimental: { proxyTimeout: 120_000, proxyClientMaxBodySize: "210mb" },
};

export default nextConfig;
