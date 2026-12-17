import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@agenda-core/core",
    "@agenda-core/api",
    "@agenda-core/db"
  ]
};

export default nextConfig;
