import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { verifyFestivalCandidate } from "./src/lib/festival-candidate-build.mjs";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/screening-room/awards": [
      "./data/screening-room/approved-forecast.json",
      "./data/screening-room/official-best-picture-nominees.json",
      "./data/screening-room/approved-big-six.json",
      "./data/screening-room/approved-big-six-rankings.json",
    ],
    "/screening-room/awards/nomination-forecast": [
      "./data/screening-room/approved-forecast.json",
      "./data/screening-room/official-best-picture-nominees.json",
      "./data/screening-room/approved-big-six.json",
      "./data/screening-room/approved-big-six-rankings.json",
    ],
    "/screening-room/forecast-status": [
      "./data/screening-room/approved-forecast.json",
      "./data/screening-room/official-best-picture-nominees.json",
    ],
    "/screening-room/library": ["./public/awards-intelligence/data/search_index.json", "./public/awards-intelligence/data/discovery_discover.json"],
    "/screening-room/recommendations": ["./public/awards-intelligence/data/search_index.json", "./public/awards-intelligence/data/discovery_discover.json"],
    "/screening-room/find-a-film": [
      "./public/awards-intelligence/data/search_index.json",
      "./public/awards-intelligence/data/discovery_discover.json",
      "./public/awards-intelligence/data/films/*.json",
    ],
    "/screening-room/collections/**": [
      "./public/awards-intelligence/data/search_index.json",
      "./public/awards-intelligence/data/discovery_discover.json",
      "./public/awards-intelligence/data/films/*.json",
    ],
    "/screening-room/film.html": ["./public/awards-intelligence/data/search_index.json", "./public/awards-intelligence/data/discovery_discover.json"],
    "/screening-room/films/**": [
      "./data/screening-room/approved-forecast.json",
      "./public/awards-intelligence/data/search_index.json",
      "./public/awards-intelligence/data/discovery_discover.json",
      "./public/awards-intelligence/data/films/*.json",
    ],
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/awards-intelligence/film.html",
          destination: "/screening-room/film.html",
          missing: [{ type: "query", key: "legacy", value: "1" }],
        },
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

export default function config(phase: string): NextConfig {
  const candidate = phase === PHASE_PRODUCTION_BUILD && verifyFestivalCandidate(process.cwd());
  return candidate ? { ...nextConfig, env: { SCREENING_ROOM_FESTIVAL_PUBLIC_CANDIDATE: "1" } } : nextConfig;
}
