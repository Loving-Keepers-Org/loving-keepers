import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Pin the project root: there are other lockfiles higher up on this machine.
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
