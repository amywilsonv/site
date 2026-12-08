import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/screening-room/awards": ["./data/screening-room/approved-forecast.json", "./data/screening-room/official-best-picture-nominees.json"],
    "/screening-room/forecast-status": ["./data/screening-room/approved-forecast.json"],
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/screening-room",
          destination: "/awards-intelligence/discovery.html",
        },
        {
          source: "/screening-room/",
          destination: "/awards-intelligence/discovery.html",
        },
        {
          source: "/projects/screening-room",
          destination: "/projects/awards-intelligence",
        },
      ],
      fallback: [
        {
          source: "/screening-room/:path*",
          destination: "/awards-intelligence/:path*",
        },
      ],
    };
  },
};

export default nextConfig;
