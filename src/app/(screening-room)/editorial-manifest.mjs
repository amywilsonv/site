export const archiveAccents = /** @type {const} */ (["terracotta", "sage", "paper"]);
const artworkPlacements = ["homepage", "archive", "detail"];

/** @template T @param {{artwork: T, artworkByPlacement?: Partial<Record<string, T>>}} collection @param {string} placement */
export function artworkForPlacement(collection, placement) {
  return collection.artworkByPlacement?.[placement] ?? collection.artwork;
}

export function validateCollections(candidate, available) {
  const byId = new Map();
  for (const item of candidate.collections) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) || byId.has(item.id) ||
        !item.title.trim() || !item.description.trim() || !["provisional", "published", "archived"].includes(item.status)) {
      throw new Error(`Invalid editorial collection: ${item.id}`);
    }
    const ids = new Set(item.films.map(film => film.workId));
    if (!ids.size || ids.size !== item.films.length ||
        [...ids].some(id => !available.has(id))) throw new Error(`Invalid work references: ${item.id}`);
    const placements = Object.entries(item.artworkByPlacement ?? {});
    if (placements.some(([placement]) => !artworkPlacements.includes(placement))
        || (item.archiveAccent !== undefined && !archiveAccents.includes(item.archiveAccent))) {
      throw new Error(`Invalid archive presentation: ${item.id}`);
    }
    for (const selection of [item.artwork, ...placements.map(([, artwork]) => artwork)]) {
      if (!selection || !ids.has(selection.workId)) throw new Error(`Invalid artwork work reference: ${item.id}`);
      if (selection.position && !/^(?:100|\d{1,2})% (?:100|\d{1,2})%$/.test(selection.position)) {
        throw new Error(`Invalid artwork position: ${item.id}`);
      }
    }
    byId.set(item.id, item);
  }
  if (candidate.featured !== null && (!byId.has(candidate.featured) || byId.get(candidate.featured)?.status === "archived")) {
    throw new Error("The featured collection must exist and cannot be archived.");
  }
  return byId;
}
