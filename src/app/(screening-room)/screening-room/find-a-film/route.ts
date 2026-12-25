import pilot from "../../../../../data/screening-room/find-a-film-pilot.json";
import { filmHref, loadWork, tmdbArt } from "../../catalog";
import { currentEra, eraOf } from "../../../../../public/awards-intelligence/find-a-film-policy.mjs";

export const dynamic = "force-dynamic";

export async function GET() {
  const era = currentEra(pilot.era);
  const films = await Promise.all(pilot.annotations.map(async annotation => {
    const work = await loadWork(annotation.id, null);
    if (!work?.entry) return null;
    const { entry, profile, historical } = work;
    if (entry.year && !eraOf(entry.year, era)) return null;
    const backdrop = tmdbArt(entry.backdrop || historical?.backdrop || profile?.film_identity.backdrop, "w780");
    const poster = tmdbArt(entry.poster);
    return {
      ...annotation, title: entry.title, year: entry.year, href: filmHref(entry.id),
      runtime: historical?.runtime || profile?.film_identity.runtime || undefined, poster, backdrop,
    };
  }));
  return Response.json({ era, limit: pilot.limit, films: films.filter(Boolean) }, {
    headers: { "Cache-Control": "no-store" },
  });
}
