import type { NextConfig } from "next";
import { remoteImagePatterns } from "./src/lib/images/imageSources";

const nextConfig: NextConfig = {
  serverExternalPackages: ["firebase-admin"],
  // Only our own storage buckets are resized (see src/lib/images/imageSources.ts).
  images: { remotePatterns: remoteImagePatterns },
};

export default nextConfig;
