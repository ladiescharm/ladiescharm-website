import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep sharp's native libvips binary out of the Turbopack bundle — it must
  // be required from node_modules at runtime or Vercel's linux-x64 build
  // fails with ERR_DLOPEN_FAILED.
  serverExternalPackages: ["sharp"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "static-01.daraz.pk",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "kwiktggzomprfhkzcllx.supabase.co",
        pathname: "/storage/v1/object/public/**",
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
