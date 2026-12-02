import type { NextConfig } from "next";
import { remoteImagePatterns } from "./src/lib/images/imageSources";

const nextConfig: NextConfig = {
  serverExternalPackages: ["firebase-admin"],
  images: {
    // Only our own storage buckets are resized (see src/lib/images/imageSources.ts).
    remotePatterns: remoteImagePatterns,
    // Firebase App Hosting's build sets images.unoptimized = true unless this is stated, which turns the resizer
    // off (/_next/image returns 404) and serves pictures at full size. Keep it explicitly false.
    unoptimized: false,
  },
};

export default nextConfig;
