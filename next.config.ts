import type { NextConfig } from "next";

// Адреса .NET-бекенду (backend/Plastchim.Api). Браузер ходить лише на сайт Next.js:
// /api і /hubs проксуються сюди, тож HttpOnly-cookie — «свій» і працює на телефонах (Safari теж).
const apiUrl = (process.env.API_URL ?? "http://localhost:5100").replace(/\/$/, "");

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${apiUrl}/api/:path*` },
      { source: "/hubs/:path*", destination: `${apiUrl}/hubs/:path*` },
    ];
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
