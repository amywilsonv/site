import { notFound, redirect } from "next/navigation";
import { Preview } from "../../../awards-preview/preview";
import { loadForecast, viewData, type ForecastQuery } from "../../../forecast-data";
import { loadOfficialNominees, officialNomineesModeEnabled } from "../../../official-nominees";
import { loadApprovedBigSix } from "../../../big-six/review-data";
import { sealedEvaluation } from "../../../big-six/evaluation-archive";
import { filmHref, forecastWork } from "../../../catalog";
import { safeFilmOrigin } from "../../../../../../public/awards-intelligence/screening-room-context.mjs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Preserved Best Picture nomination forecast" };

export default async function NominationArchive({ searchParams }: { searchParams: Promise<ForecastQuery> }) {
  const official = officialNomineesModeEnabled() ? await loadOfficialNominees() : null;
  if (!official) notFound();
  const [integrated, forecast] = await Promise.all([loadApprovedBigSix(official), loadForecast("canonical")]);
  if (!integrated || !forecast || !sealedEvaluation(integrated, forecast)) notFound();
  const query = await searchParams;
  if (query.film && forecast.films.some(film => film.id === query.film)) {
    const params = new URLSearchParams({ from: "awards" });
    const back = safeFilmOrigin(query.back);
    if (back) params.set("back", back);
    redirect(`${filmHref(forecastWork(query.film, forecast.recordId))}?${params}#forecast`);
  }
  return <Preview data={viewData(forecast, query)} query={query} />;
}
