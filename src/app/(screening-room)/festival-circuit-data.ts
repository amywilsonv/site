import rawManifest from "../../../data/screening-room/festival-circuit.json";
import recommendations from "../../../data/screening-room/discover-recommendations.json";
import { circuitToday } from "../../../public/awards-intelligence/festival-circuit-policy.mjs";
import { festivalEdition, filmHref, loadCatalog, loadWork, sourceUrl, tmdbArt } from "./catalog";
import { isLimitedFestival, limitedFestivalShell } from "./festival-evidence-data";
import { recommendationEvidence } from "./discover-recommendation-policy.mjs";

type DatedLink = { date: string; source: string; label?: string };
type Edition = {
  start: string; end: string; place: string; source: string;
  lineup?: DatedLink; results?: DatedLink;
  films?: [string, string, string, string, string?, string?][];
};
type Festival = {
  id: string; name: string; fullName: string; accent: string;
  photo?: { file: string; caption: string; source: string; license: string };
  editions: Edition[];
};
// The screened manifest omits optional programme keys, so their types cannot
// be inferred from the JSON used for a limited build.
const manifest = rawManifest as Omit<typeof rawManifest, "festivals"> & { festivals: Festival[] };
export const circuitManifest = manifest;

export async function loadCircuit(privatePreview = false) {
  const catalog = await loadCatalog();
  const today = circuitToday();
  const festivals = await Promise.all(manifest.festivals.map(async festival => ({
    id: festival.id, name: festival.name, fullName: festival.fullName, accent: festival.accent,
    photo: privatePreview || !isLimitedFestival(festival.id) || ["cannes.jpg", "sxsw.jpg"].includes(festival.photo?.file ?? "")
      ? festival.photo : undefined,
    editions: await Promise.all(festival.editions.map(async edition => {
      const year = edition.start.slice(0, 4);
      const key = `${festival.id}:${year}`;
      if (!privatePreview && isLimitedFestival(festival.id)) {
        const shell = limitedFestivalShell(key);
        const source = shell?.programme ?? edition.source;
        const publicationState = shell?.state ?? "unknown";
        const announcementDate = shell?.announcementDate ?? edition.lineup?.date;
        const lineup = publicationState !== "unknown" && announcementDate
          ? { date: announcementDate, source, label: publicationState === "partial" ? "Programme announced in part" : "Programme announced" }
          : undefined;
        return { year, start: edition.start, end: edition.end, place: edition.place, website: edition.source, source,
          publicationState, publicCoverage: "limited", officialAnnouncement: { state: publicationState, date: announcementDate },
          lineup, results: undefined, films: [] };
      }
      const selected = "films" in edition ? edition.films || [] : [];
      const films = await Promise.all(selected.map(async ([legacy, title, director, section, prize, availableFrom]) => {
        const entry = catalog.byLegacy.get(legacy);
        if (!entry) return null;
        const records = entry.festivals.filter(record =>
          record.verified !== false && festivalEdition(record) === key && sourceUrl(record.source_url));
        if (!records.length) return null;
        const work = await loadWork(entry.id, null);
        const still = tmdbArt(entry.backdrop || work?.profile?.film_identity.backdrop, "w780");
        if (!still) return null;
        const { observations } = recommendationEvidence(recommendations, entry.id, today);
        const seasonEvidence = observations.filter(row =>
          row.scope === "film" && row.outcome === "winner" && ["critics-association", "festival-critics", "film-award"].includes(row.kind))
          .map(({ category, publisher, date, checked, kind }) => ({ category, publisher, date, checked, kind }));
        const screenings = records.map(row => row.screening_date).filter(date => date && /^\d{4}-\d{2}-\d{2}$/.test(date));
        return { title, director, section, prize, availableFrom, screenings, seasonEvidence, still, href: filmHref(entry.id) };
      }));
      return { ...edition, year, lineup: "lineup" in edition ? edition.lineup : undefined, results: "results" in edition ? edition.results : undefined, films: films.filter(Boolean) };
    })),
  })));
  return { festivals, policy: manifest.policy, replays: manifest.replays };
}

export async function loadEditionProgramme(key: string) {
  const { byLegacy } = await loadCatalog();
  const programme = new Map<string, { title: string; href: string; sections: Set<string> }>();
  for (const entry of byLegacy.values()) {
    const records = entry.festivals.filter(record =>
      record.verified !== false && festivalEdition(record) === key && sourceUrl(record.source_url));
    if (!records.length) continue;
    const existing = programme.get(entry.id);
    const film = existing ?? { title: entry.title, href: filmHref(entry.id), sections: new Set<string>() };
    for (const record of records) {
      const section = record.section || record.selection_status;
      if (section) film.sections.add(section);
    }
    if (!existing) programme.set(entry.id, film);
  }
  return [...programme.values()]
    .sort((a,b) => a.title.localeCompare(b.title))
    .map(film => ({ ...film, sections: [...film.sections] }));
}
