import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "static-01.daraz.pk",
        pathname: "/**",
      },
    ],
  },
  experimental: {
    serverActions: {
      // Bumped from 2mb — review submissions can carry up to 4 photos.
      bodySizeLimit: '10mb',
    },
  },
};

export default nextConfig;
