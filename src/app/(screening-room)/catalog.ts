import { readFile } from "node:fs/promises";
import path from "node:path";
import launchForecast from "../../../data/screening-room/launch-forecast-pin.json" with { type: "json" };
import projection from "../../../data/screening-room/catalog-projection.json" with { type: "json" };
import recommendations from "../../../data/screening-room/discover-recommendations.json" with { type: "json" };
import findFilmPilot from "../../../data/screening-room/find-a-film-pilot.json" with { type: "json" };
import { buildEditorialEdition, categories } from "../../../public/awards-intelligence/discover-editorial.mjs";
import { evaluateRecommendations, recommendationKeys } from "./discover-recommendation-policy.mjs";
import type { PreviewData } from "./awards-preview/preview";

export type Recognition = {
  body: string; kind: string; category: string; date?: string | null;
  source?: string | null; recipients?: string[]; participant?: string | null;
  edition?: number;
  participants?: { name: string; role: string }[];
};

type FestivalRecord = {
  festival_name: string; festival_year?: number | string; edition_year?: number | string;
  section?: string; selection_status?: string; screening_date?: string; award?: string; source_url?: string;
  verified?: boolean;
};

type IndexRecord = {
  id: string; title: string; alternate_titles?: string[]; release_year?: string | number;
  poster?: string; director?: string; genres?: string[]; tmdb_id?: string | number;
};

export type CatalogEntry = {
  id: string; profileId?: string; tmdb?: string; title: string; aliases: string[];
  year?: number; genres: string[]; poster?: string | null; backdrop?: string | null; festivals: FestivalRecord[];
  categoryKeys: string[]; search: string;
};

export type PublicProfile = {
  film_identity: {
    imdb_id?: string; original_title?: string; year?: number; synopsis?: string; backdrop?: string;
    release_date?: string; release_display?: string; runtime?: number;
  };
  talent?: { director?: string; principal_cast?: string[] };
  festival?: { festival_history?: FestivalRecord[] };
  ratings?: { tmdb?: { vote_average?: number; rating?: number; vote_count?: number; source_url?: string; retrieved_at?: string; status?: string } };
  performance?: { watch_providers?: {
    country?: string; retrieved_at?: string; source_url?: string;
    flatrate?: Provider[]; rent?: Provider[]; buy?: Provider[]; free?: Provider[]; ads?: Provider[];
  } };
  editorial?: { editorial_summary?: string };
};
type Provider = { provider_name?: string };

const publicData = path.join(process.cwd(), "public", "awards-intelligence", "data");
const reviewedForecasts = new Set([projection.forecastRecord, launchForecast.approvedRecord]);
const reviewedByProvider = new Map(projection.reviewed.map(row => [row.tmdb, row]));
const registry = new Map(Object.entries(projection.registry));
const conflicts = new Set<string>(projection.conflicts);
const recommendationWorks = new Map(recommendations.works.map(work => [work.id, {
  ...work, aliases: [], cast: [], festivals: [], recognition: [], releaseDate: null,
}]));
const recommendationAliases = new Map(recommendations.works.flatMap(work => (work.legacyIds ?? []).map(alias => [alias, work.id])));
const editorialProviderIds = new Map(projection.editorial.map(entry => [entry.tmdb, entry.id]));
const findFilmWorks = new Map(findFilmPilot.acquisitions.filter(work => !conflicts.has(work.tmdb)).map(work => [work.id, {
  ...work, id: providerWork(work.tmdb), aliases: [], cast: [], festivals: [], recognition: [], releaseDate: null,
  metadataSource: `https://www.themoviedb.org/movie/${work.tmdb}`,
}]));
const supplementary = new Map([...findFilmWorks.values(), ...projection.historical, ...projection.editorial, ...recommendationWorks.values()]
  .map(entry => [entry.id, entry]));

export const libraryCategories = [
  { key: "all", label: "All films" },
  ...categories.filter(({ key }) => key !== "awards"),
  { key: "big_releases", label: "Major Releases" },
  { key: "buzz", label: "Buzz" },
];

const festivals = [
  ["cannes", "Cannes", "festival de cannes"],
  ["venice", "Venice", "venice international film festival"],
  ["tiff", "TIFF", "toronto international film festival"],
  ["nyff", "New York Film Festival", "nyff"],
  ["sundance", "Sundance", "sundance film festival"],
  ["telluride", "Telluride", "telluride film festival"],
];
const festivalLabels = new Map(festivals.map(([key, label]) => [key, label]));
const festivalAliases = new Map(festivals.flatMap(([key, label, ...aliases]) =>
  [key, label, ...aliases].map(alias => [alias.toLowerCase(), key] as const),
));
export const normalizeFestival = (name: string) => festivalAliases.get(name.trim().toLowerCase()) || "";
function festivalYear(row: FestivalRecord) {
  const year = Number(row.festival_year || row.edition_year);
  return year >= 1900 && year <= 2100 ? year : undefined;
}

export function festivalEdition(row: FestivalRecord) {
  const event = normalizeFestival(row.festival_name);
  const year = festivalYear(row);
  return event && year ? `${event}:${year}` : "";
}

function providerWork(tmdb: string) {
  return reviewedByProvider.get(tmdb)?.id || registry.get(tmdb) || editorialProviderIds.get(tmdb) || `tmdb:${tmdb}`;
}

export function forecastWork(id: string, recordId: string) {
  if (reviewedForecasts.has(recordId)) {
    const reviewed = projection.reviewed.find(row => row.forecastAliases.includes(id));
    if (reviewed) return reviewed.id;
  }
  const provider = /^tmdb:(\d+)$/.exec(id)?.[1];
  // Source-only candidates and provider conflicts stay isolated until reviewed.
  return provider && !conflicts.has(provider) ? providerWork(provider) : `forecast:${id}`;
}

function discoverWork(record: IndexRecord) {
  const tmdb = record.tmdb_id ? String(record.tmdb_id) : "";
  return /^\d+$/.test(tmdb) && !conflicts.has(tmdb) ? providerWork(tmdb)
    : recommendationAliases.get(record.id) || `discover:${record.id}`;
}

export const filmHref = (id: string, section?: string) =>
  `/screening-room/films/${encodeURIComponent(id)}${section ? `#${section}` : ""}`;

export function tmdbArt(value?: string | null, size = "w342") {
  if (!value) return undefined;
  const file = /^\/[a-zA-Z0-9_.-]+$/.test(value) ? value :
    /^https:\/\/image\.tmdb\.org\/t\/p\/[^/]+(\/[a-zA-Z0-9_.-]+)$/.exec(value)?.[1];
  return file ? `https://image.tmdb.org/t/p/${size}${file}` : undefined;
}

export function sourceUrl(value?: string | null) {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

const normalized = (value: string) => value.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const readPublic = async <T,>(file: string): Promise<T> => JSON.parse(await readFile(path.join(publicData, file), "utf8"));

async function buildCatalog() {
  const [searchIndex, discovery] = await Promise.all([
    readPublic<{ records: IndexRecord[] }>("search_index.json"),
    readPublic<Parameters<typeof buildEditorialEdition>[0]>("discovery_discover.json"),
  ]);
  const current = discovery.views.all.all_items as Array<{
    tile: { profile_id: string; backdrop_url?: string }; detail: { festival_history?: FestivalRecord[]; backdrop_url?: string };
  }>;
  const byProfile = new Map(current.map(item => [item.tile.profile_id, item]));
  const edition = buildEditorialEdition(discovery, discovery.metadata.source_data_date);
  const membership = new Map<string, string[]>();
  for (const [key, view] of Object.entries(discovery.views)) {
    if (!["festivals", "big_releases", "buzz"].includes(key)) continue;
    for (const item of (view as typeof discovery.views.all).all_items) {
      membership.set(item.tile.profile_id, [...(membership.get(item.tile.profile_id) || []), key]);
    }
  }
  const editorialCollections: Record<string, { item: (typeof current)[number] }[]> = edition.collections;
  for (const [key, records] of Object.entries(editorialCollections)) {
    if (key === "festivals") continue; // The full library keeps the wider existing festival collection.
    for (const { item } of records) {
      membership.set(item.tile.profile_id, [...(membership.get(item.tile.profile_id) || []), key]);
    }
  }
  const byLegacy = new Map<string, CatalogEntry>();
  const byId = new Map<string, CatalogEntry>();
  for (const row of searchIndex.records) {
    const id = discoverWork(row);
    const reviewedWork = recommendationWorks.get(id);
    const discoveryItem = byProfile.get(row.id);
    const entry = {
      id, profileId: row.id, tmdb: row.tmdb_id ? String(row.tmdb_id) : reviewedWork?.tmdb, title: reviewedWork?.title || row.title,
      aliases: row.alternate_titles || [], year: Number(row.release_year) || reviewedWork?.year,
      poster: row.poster || reviewedWork?.poster,
      backdrop: reviewedWork?.backdrop || discoveryItem?.detail.backdrop_url || discoveryItem?.tile.backdrop_url,
      genres: row.genres?.length ? row.genres : reviewedWork?.genres || [], festivals: discoveryItem?.detail.festival_history || [],
      categoryKeys: membership.get(row.id) || [],
      search: normalized([row.title, ...(row.alternate_titles || []), ...(reviewedWork?.directors ?? []), row.director].filter(Boolean).join(" ")),
    };
    byLegacy.set(row.id, entry);
    byId.set(id, entry);
  }
  for (const entry of supplementary.values()) {
    if (!byId.has(entry.id)) byId.set(entry.id, {
      ...entry, categoryKeys: entry.festivals.length ? ["festivals"] : [],
      search: normalized([entry.title, ...entry.aliases, ...entry.directors].join(" ")),
    });
  }
  return { byLegacy, byId, entries: [...byId.values()] };
}
let catalog: ReturnType<typeof buildCatalog> | undefined;
export function loadCatalog() {
  return catalog ??= buildCatalog().catch(error => { catalog = undefined; throw error; });
}

export function recommendedCatalog(entries: CatalogEntry[], asOf?: string) {
  const selection = evaluateRecommendations(recommendations, new Set(entries.map(entry => entry.id)), asOf);
  const membership = new Map<string, string[]>();
  for (const [key, rows] of Object.entries(selection)) {
    for (const { id } of rows) membership.set(id, [...(membership.get(id) ?? []), key]);
  }
  return entries.map(entry => ({ ...entry, categoryKeys: [
    ...entry.categoryKeys.filter(key => !recommendationKeys.includes(key)),
    ...(membership.get(entry.id) ?? []),
  ] }));
}

export type Query = Record<string, string | string[] | undefined>;
export const first = (value: Query[string]) => Array.isArray(value) ? value[0] || "" : value || "";
export const PAGE_SIZE = 30;
export function filterCatalog(entries: CatalogEntry[], query: Query) {
  const text = normalized(first(query.q).trim()).slice(0, 160);
  const year = Number(first(query.year));
  const edition = first(query.edition);
  const genre = first(query.genre);
  const namedFestival = first(query.festival);
  const festival = normalizeFestival(namedFestival);
  const category = libraryCategories.find(({ key }) => key === first(query.category)) || libraryCategories[0];
  const results = entries.filter(entry => {
    const events = new Set(entry.festivals.map(row => normalizeFestival(row.festival_name)).filter(Boolean));
    return (category.key === "all" || entry.categoryKeys.includes(category.key))
      && (!text || text.split(/\s+/).every(word => entry.search.includes(word)))
      && (!year || entry.year === year)
      && (!genre || entry.genres.includes(genre))
      && (!namedFestival || (namedFestival === "Multiple Festivals" ? events.size > 1 : events.has(festival)))
      && (!edition || entry.festivals.some(row => festivalEdition(row) === edition &&
        (!festival || normalizeFestival(row.festival_name) === festival)));
  });
  const sort = first(query.sort);
  if (sort === "Release Date") results.sort((a, b) => (b.year || 0) - (a.year || 0) || a.title.localeCompare(b.title));
  else if (category.key === "all" || sort === "Title") results.sort((a, b) => a.title.localeCompare(b.title));
  return { category, results };
}

export function catalogFacets(entries: CatalogEntry[]) {
  const ed = [...new Set(entries.flatMap(entry => entry.festivals.map(festivalEdition)).filter(Boolean))].sort();
  return {
    years: [...new Set(entries.flatMap(entry => entry.year ? [entry.year] : []))].sort((a, b) => b - a),
    genres: [...new Set(entries.flatMap(entry => entry.genres))].sort(),
    festivals: [...festivalLabels].filter(([key]) =>
      entries.some(entry => entry.festivals.some(row => normalizeFestival(row.festival_name) === key))),
    editions: ed.map(key => {
      const [festival, year] = key.split(":");
      return [key, `${festivalLabels.get(festival)} ${year}`] as const;
    }),
  };
}

export function preferredForecast(work: string, data: PreviewData | null) {
  if (!data) return undefined;
  const reviewed = projection.reviewed.find(row => row.id === work);
  if (reviewed) return data.films.find(film => film.id === `tmdb:${reviewed.tmdb}`);
  return data.films.find(film => forecastWork(film.id, data.recordId) === work);
}

export function relatedRecognition(work: string, data: PreviewData | null) {
  return data && reviewedForecasts.has(data.recordId)
    ? projection.reviewed.find(row => row.id === work)?.recognition || []
    : [];
}

export async function loadWork(id: string, data: PreviewData | null) {
  const catalog = await loadCatalog();
  id = id.startsWith("discover:") ? recommendationAliases.get(id.slice("discover:".length)) ?? id : id;
  id = findFilmWorks.get(id)?.id ?? id;
  const entry = catalog.byId.get(id);
  const historical = supplementary.get(id);
  const forecast = preferredForecast(id, data);
  if (!entry && !forecast) return null;
  const profile = entry?.profileId && /^[a-z0-9-]+$/i.test(entry.profileId)
    ? await readPublic<PublicProfile>(`films/${entry.profileId}.json`).catch(() => null) : null;
  return { entry, historical, forecast, profile };
}

export function collectRecognition(rows: Recognition[], programmes: FestivalRecord[]) {
  const events = new Map<string, Recognition>();
  const add = (row: Recognition) => {
    const festival = normalizeFestival(row.body);
    const body = festivalLabels.get(festival) || row.body;
    const key = JSON.stringify([body, normalized(row.category), row.kind,
      row.edition || row.date?.slice(0, 4) || "", festival ? "" : row.date || ""]);
    const old = events.get(key);
    if (!old) events.set(key, { ...row, body });
    else {
      events.set(key, { ...old, source: old.source || row.source, date: old.date || row.date,
        participant: old.participant || row.participant, participants: old.participants ?? row.participants,
        recipients: [...new Set([...(old.recipients || []), ...(row.recipients || [])])] });
    }
  };
  rows.forEach(add);
  for (const row of programmes) {
    if (row.verified === false || (!row.section && !row.selection_status && !row.award)) continue;
    add({ body: row.festival_name, category: row.section || row.selection_status || "Official programme",
      kind: "selection", edition: festivalYear(row), date: row.screening_date, source: row.source_url });
    if (row.award && sourceUrl(row.source_url)) add({ body: row.festival_name, category: row.award, kind: "prize",
      edition: festivalYear(row), date: row.screening_date, source: row.source_url });
  }
  return [...events.values()];
}
