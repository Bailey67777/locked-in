import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // The front page is Hugo OS (public/os, plain files). The app before it is still at /days and /journal.
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/os/index.html" }], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;
