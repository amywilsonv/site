import manifest from "../../../data/screening-room/editorial-collections.json" with { type: "json" };
import projection from "../../../data/screening-room/catalog-projection.json" with { type: "json" };
import { filmHref, loadCatalog, loadWork, tmdbArt } from "./catalog";
import { artworkForPlacement, validateCollections, type archiveAccents } from "./editorial-manifest.mjs";

type Artwork = { workId: string; position?: string };
type ArtworkPlacement = "homepage" | "archive" | "detail";

export type EditorialCollection = {
  id: string; title: string; description: string;
  status: "provisional" | "published" | "archived";
  artwork: Artwork;
  artworkByPlacement?: Partial<Record<ArtworkPlacement, Artwork>>;
  archiveAccent?: (typeof archiveAccents)[number];
  films: { workId: string; note?: string }[];
};
export type CollectionIndex = { featured: string | null; collections: EditorialCollection[] };
const index = manifest as CollectionIndex;
const supplements = new Map([...projection.historical, ...projection.editorial].map(item => [item.id, item]));
export const collectionHref = (id: string) => `/screening-room/collections/${encodeURIComponent(id)}`;

export function findCollection(id: string) {
  return index.collections.find(collection => collection.id === id);
}

export function collectionsForWork(id: string) {
  return index.collections.filter(collection => collection.films.some(film => film.workId === id));
}

export async function loadCollections() {
  const catalog = await loadCatalog();
  const byId: Map<string, EditorialCollection> = validateCollections(index, new Set(catalog.entries.map(entry => entry.id)));
  return { featured: index.featured ? byId.get(index.featured) : undefined, collections: [...byId.values()] };
}

async function collectionFilm(collection: EditorialCollection, workId: string, note?: string) {
  const catalog = await loadCatalog();
  const entry = catalog.byId.get(workId);
  if (!entry) throw new Error(`Collection ${collection.id} references an unavailable work: ${workId}`);
  const facts = supplements.get(workId);
  const profile = facts ? null : (await loadWork(workId, null))?.profile;
  return {
    title: entry.title, year: entry.year, workId, note,
    director: facts?.directors.join(", ") || profile?.talent?.director,
    backdrop: tmdbArt(facts?.backdrop || profile?.film_identity.backdrop, "w1280"),
    poster: tmdbArt(entry.poster),
    href: `${filmHref(workId)}?${new URLSearchParams({ collection: collection.id })}`,
  };
}

export async function collectionPreview(collection: EditorialCollection, placement: "homepage" | "archive") {
  const selection = artworkForPlacement(collection, placement);
  const { title, backdrop, poster } = await collectionFilm(collection, selection.workId);
  return { collection, image: backdrop || poster, imageTitle: title, position: selection.position || "50% 50%" };
}

export async function collectionDetails(collection: EditorialCollection) {
  const selection = artworkForPlacement(collection, "detail");
  const entries = await Promise.all(collection.films.map(({ workId, note }) => collectionFilm(collection, workId, note)));
  const artwork = entries.find(entry => entry.workId === selection.workId);
  return { entries, artwork, position: selection.position || "50% 50%" };
}
