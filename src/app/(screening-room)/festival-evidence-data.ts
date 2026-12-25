import { createHash, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import scope from "../../../data/screening-room/festival-edition-scope.json";
import { circuitToday } from "../../../public/awards-intelligence/festival-circuit-policy.mjs";
import { editionEvidence } from "./festival-evidence.mjs";
import { festivalSignals } from "./festival-highlights.mjs";
import { publicEditionEvidence } from "./festival-publication.mjs";

const limitedCandidate = process.env.SCREENING_ROOM_FESTIVAL_PUBLIC_CANDIDATE === "1";
export const isLimitedFestival = (id: string) => limitedCandidate || scope.limitedFestivals.includes(id);
export const isPrivateFestivalPreview = (host: string | null) =>
  !process.env.VERCEL && process.env.SCREENING_ROOM_FESTIVAL_PUBLIC_CANDIDATE !== "1" &&
  !existsSync(join(process.cwd(), ".festival-public-candidate.json")) &&
  Boolean(process.env.SCREENING_ROOM_PRIVATE_FESTIVALS &&
    isAbsolute(process.env.SCREENING_ROOM_PRIVATE_FESTIVALS) &&
    host && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host));

async function privateManifest(host: string | null) {
  return isPrivateFestivalPreview(host)
    ? JSON.parse(await readFile(process.env.SCREENING_ROOM_PRIVATE_FESTIVALS!, "utf8")) : null;
}

async function publicPacket() {
  if (limitedCandidate) return null;
  const file = process.env.SCREENING_ROOM_FESTIVAL_PUBLIC_PACKET;
  const pin = process.env.SCREENING_ROOM_FESTIVAL_PUBLIC_SHA256;
  if (!file || !isAbsolute(file) || !pin || !/^[a-f0-9]{64}$/.test(pin)) return null;
  try {
    const bytes = await readFile(file);
    if (!timingSafeEqual(createHash("sha256").update(bytes).digest(), Buffer.from(pin, "hex"))) return null;
    return JSON.parse(bytes.toString("utf8"));
  } catch {
    return null;
  }
}

type LimitedShell = {
  state: string; note: string; programme: string; tickets?: string; announcementDate?: string;
  milestones?: { id: string; date: string; label: string; time?: string; source: { url: string } }[];
};
export function limitedFestivalShell(key: string): LimitedShell | undefined {
  return scope.shells[key as keyof typeof scope.shells];
}

export async function loadFestivalEvidence(key: string, asOf: string, host: string | null) {
  if (isPrivateFestivalPreview(host)) {
    const manifest = await privateManifest(host);
    const projection = editionEvidence(manifest, key, asOf);
    return projection ? { ...projection, visibility: "private" as const, artwork: {} as Record<string, { artwork?: string }> } : null;
  }
  return publicEditionEvidence(await publicPacket(), key, asOf, circuitToday());
}

// Both readers use the same approved projection. Local overlay access stays loopback-only.
export async function loadFestivalSignals(workId: string, asOf: string, host: string | null) {
  const preview = isPrivateFestivalPreview(host);
  const manifest = preview ? await privateManifest(host) : await publicPacket();
  const rows = Object.keys(manifest?.editions ?? {}).flatMap(edition => {
    const evidence = preview ? editionEvidence(manifest, edition, asOf) :
      publicEditionEvidence(manifest, edition, asOf, circuitToday());
    return evidence ? festivalSignals(evidence, workId, asOf).map(fact => ({ ...fact, edition })) : [];
  });
  return [...new Map(rows.map(fact => [fact.observationId || `${fact.edition}:${fact.id}`, fact])).values()];
}
