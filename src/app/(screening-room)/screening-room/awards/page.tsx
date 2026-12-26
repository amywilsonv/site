import { redirect } from "next/navigation";
import { Preview } from "../../awards-preview/preview";
import { loadForecast, rehearsalEnabled, viewData, type ForecastQuery } from "../../forecast-data";
import { loadOfficialNominees, officialNomineesModeEnabled } from "../../official-nominees";
import { ScreeningRoomFrame } from "../../screening-room-frame";
import { buildHostedPreviewFixture, hostedPreviewFixtureEnabled } from "../../hosted-preview-fixture";
import { BigSix } from "../../big-six/big-six";
import { archiveHref, sealedEvaluation } from "../../big-six/evaluation-archive";
import { publicationPolicy } from "../../big-six/contract";
import { loadApprovedBigSix, loadBigSixReview } from "../../big-six/review-data";
import { filmHref, forecastWork } from "../../catalog";
import { safeFilmOrigin } from "../../../../../public/awards-intelligence/screening-room-context.mjs";
import s from "../../awards-preview/preview.module.css";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return { title: "Awards Intelligence", robots: rehearsalEnabled() || hostedPreviewFixtureEnabled()
      || publicationPolicy(process.env).localReview
    ? { index: false, follow: false } : undefined };
}

export default async function Awards({ searchParams }: { searchParams: Promise<ForecastQuery & { bigSix?: string; checkpoint?: string }> }) {
  const query = await searchParams;
  if (publicationPolicy(process.env).localReview) {
    if (query.bigSix === "pre") return <Preview data={viewData(buildHostedPreviewFixture(), {})} query={{}} />;
    if (query.bigSix === "historical" || query.bigSix === "historical-tie" || query.bigSix === "synthetic") {
      const review = await loadBigSixReview(query.bigSix);
      if (review) return <BigSix data={review} requestedCategory={query.category} requestedCheckpoint={query.checkpoint} />;
    }
  }
  const official = officialNomineesModeEnabled() ? await loadOfficialNominees() : null;
  if (official) {
    const integrated = await loadApprovedBigSix(official);
    if (integrated) {
      const at = Date.now();
      const forecast = await loadForecast("canonical");
      const archive = sealedEvaluation(integrated, forecast);
      return <BigSix data={archive ? integrated : { ...integrated, evaluation: null }}
        requestedCategory={query.category} requestedCheckpoint={query.checkpoint} asOf={at}
        archiveHref={archive ? archiveHref : undefined} evaluationCards={archive?.cards}
        closeReached={integrated.milestones.some(m => m.checkpoint === "final_voting_close" && Date.parse(m.at) <= at)} />;
    }
    return <ScreeningRoomFrame navigation={null}><div className={s.shell}>
      <h1>Best Picture nominees</h1>
      <section className={s.content} aria-label="Academy nominations">
        <ul>{official.titles.map(title => <li key={title}>{title}</li>)}</ul>
        <p><a href={official.announcementUrl}>Official Academy results</a></p>
      </section>
    </div></ScreeningRoomFrame>;
  }
  const data = await loadForecast("canonical");
  if (!data) {
    const params = new URLSearchParams();
    for (const [key, values] of Object.entries(query)) {
      for (const value of Array.isArray(values) ? values : [values]) if (value) params.append(key, value);
    }
    redirect(`/screening-room/${params.size ? "?" + params.toString() : ""}#awards-intelligence`);
  }
  if (!data.fixture && !rehearsalEnabled() && typeof query.film === "string") {
    const work = forecastWork(query.film, data.recordId);
    if (data.films.some(film => film.id === query.film || forecastWork(film.id, data.recordId) === work)) {
      const params = new URLSearchParams({ from: "awards" });
      const back = safeFilmOrigin(query.back);
      if (back) params.set("back", back);
      redirect(`${filmHref(work)}?${params}#forecast`);
    }
  }
  return <Preview data={viewData(data, query)} query={query} />;
}
