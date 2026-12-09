import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Los CSV de /data se leen en el servidor al cargar las fuentes: hay que
  // incluirlos en el despliegue de Vercel.
  outputFileTracingIncludes: {
    "/admin": ["./data/*.csv"],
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
