import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["jsdom"],
  allowedDevOrigins: ['*.*.*.*'],
  images: {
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
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
};

export default nextConfig;
