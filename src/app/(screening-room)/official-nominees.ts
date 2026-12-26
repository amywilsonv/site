import { readFile, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, sep } from "node:path";

export const academyCeremonyUrl = "https://www.oscars.org/oscars/ceremonies/2027";

export function officialNomineesModeEnabled(env = process.env) {
  return env.SCREENING_ROOM_V3_PUBLIC === "1" && env.SCREENING_ROOM_V3_OFFICIAL_NOMINEES === "1";
}

export function parseOfficialNominees(value: unknown, now = Date.now()) {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (row.contract !== "screening-room-official-nominees-v1" || row.season !== 2026
      || row.category !== "Best Picture" || row.status !== "ACADEMY_CONFIRMED"
      || typeof row.announcementUrl !== "string" || typeof row.announcedAt !== "string"
      || !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(row.announcedAt)) return null;

  const announced = Date.parse(row.announcedAt);
  if (!(announced >= Date.parse("2027-01-21T00:00:00-05:00") && announced <= now)) return null;

  let source: URL;
  try { source = new URL(row.announcementUrl); } catch { return null; }
  if (source.protocol !== "https:" || source.username || source.password || source.port
      || !(source.href === academyCeremonyUrl
        || (source.hostname === "press.oscars.org" && /^\/news\/[^/]+\/?$/.test(source.pathname)))) return null;

  if (!Array.isArray(row.titles) || row.titles.length !== 10
      || !row.titles.every((title): title is string => typeof title === "string" && !!title.trim())) return null;
  const titles = row.titles.map(title => title.trim());
  if (new Set(titles.map(title => title.toLowerCase().normalize())).size !== titles.length) return null;
  return { titles: titles.sort(new Intl.Collator("en").compare), announcementUrl: source.href, announcedAt: row.announcedAt };
}

export async function loadOfficialNominees() {
  const pin = process.env.SCREENING_ROOM_V3_OFFICIAL_NOMINEES_SHA256;
  if (!pin || !/^[a-f0-9]{64}$/.test(pin)) return null;
  try {
    const directory = await realpath(join(process.cwd(), "data/screening-room"));
    const path = await realpath(join(directory, "official-best-picture-nominees.json"));
    if (!path.startsWith(directory + sep) || path.split(sep).includes("public")) return null;
    const body = await readFile(path);
    if (body.length > 16_384 || createHash("sha256").update(body).digest("hex") !== pin) return null;
    return parseOfficialNominees(JSON.parse(body.toString("utf8")));
  } catch {
    return null;
  }
}
