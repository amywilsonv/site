import { readFile, realpath } from "node:fs/promises";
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
  if (!(announced >= Date.parse("2027-01-01T00:00:00-08:00") && announced <= now)) return null;

  let source: URL;
  try { source = new URL(row.announcementUrl); } catch { return null; }
  if (source.protocol !== "https:" || source.username || source.password || source.port
      || !(source.href === academyCeremonyUrl
        || (source.hostname === "press.oscars.org" && /^\/news\/[^/]+\/?$/.test(source.pathname)))) return null;

  if (!Array.isArray(row.titles) || row.titles.length !== 10
      || !row.titles.every((title): title is string => typeof title === "string" && !!title.trim())) return null;
  const titles = row.titles.map(title => title.trim());
  if (new Set(titles.map(title => title.toLowerCase().normalize())).size !== titles.length) return null;
  return { titles: titles.sort(new Intl.Collator("en").compare), announcementUrl: source.href };
}

export async function loadOfficialNominees() {
  try {
    const path = await realpath(join(process.cwd(), "data/screening-room/official-best-picture-nominees.json"));
    if (path.split(sep).includes("public")) return null;
    return parseOfficialNominees(JSON.parse(await readFile(path, "utf8")));
  } catch {
    return null;
  }
}
