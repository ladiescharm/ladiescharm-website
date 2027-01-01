import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["jsdom"],
  allowedDevOrigins: ['*.*.*.*'],
  // Storefront WebPs are already encoded. Serve other images from their origin.
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "static-01.daraz.pk",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "lzd-u.slatic.net",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "img.drz.lazcdn.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "kwiktggzomprfhkzcllx.supabase.co",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
    ],
  },
  async headers() {
    return [
      {
        // Filenames contain a hash of the encoded file.
        source: "/storefront/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
};

export default nextConfig;
