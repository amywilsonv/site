import manifest from "../../../../../data/screening-room/discover-recommendations.json";
import { filmHref, loadCatalog, tmdbArt } from "../../catalog";
import { selectHighlights } from "../../discover-spotlight.mjs";
import { evaluateRecommendations, reviewDate } from "../../discover-recommendation-policy.mjs";

export const dynamic = "force-dynamic";

export async function GET() {
  const { byId } = await loadCatalog();
  const asOf = reviewDate();
  const lists = evaluateRecommendations(manifest, new Set(byId.keys()), asOf);
  const categories = Object.fromEntries(Object.entries({ ...lists, highlights: selectHighlights(manifest, lists, asOf) }).map(([category, rows]) => [
    category, rows.flatMap(row => {
      const work = byId.get(row.id);
      return work ? [{
        title: work.title, href: filmHref(work.id), poster: tmdbArt(work.poster), backdrop: tmdbArt(work.backdrop, "w780"),
        legacyId: work.profileId, reason: row.reason, viewingContext: row.viewingContext,
      }] : [];
    }),
  ]));
  return Response.json({ asOf, categories, reviewedIds: manifest.films.flatMap(({ id }) => {
    const legacyId = byId.get(id)?.profileId;
    return legacyId ? [legacyId] : [];
  }) }, { headers: { "Cache-Control": "no-store" } });
}
