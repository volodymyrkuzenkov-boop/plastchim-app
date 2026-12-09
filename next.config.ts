import type { NextConfig } from "next";

// Адреса .NET-бекенду (backend/Plastchim.Api). Браузер ходить лише на сайт Next.js:
// /api і /hubs проксуються сюди, тож HttpOnly-cookie — «свій» і працює на телефонах (Safari теж).
const apiUrl = (process.env.API_URL ?? "http://localhost:5100").replace(/\/$/, "");

const nextConfig: NextConfig = {
  // Самодостатня збірка для IIS (HttpPlatformHandler запускає .next/standalone/server.js), див. publish.ps1.
  output: "standalone",
  // Корінь трасування — сам проєкт (інакше Next може взяти теку вище з іншим package-lock.json,
  // і server.js опиниться у вкладеній теці всередині standalone).
  outputFileTracingRoot: process.cwd(),
  experimental: {
    agentFeedback: true,
    // Перевірка instant navigation (dev) — лише для сегментів з явним `export const instant`.
    // Сторінки порталу закриті клієнтським AuthGate (рендеряться в браузері після перевірки сесії),
    // тому неявна перевірка на кожній сторінці дає тільки хибне «segment dropped from rendering».
    instantInsights: {
      validationLevel: "manual-warning",
    },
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
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
