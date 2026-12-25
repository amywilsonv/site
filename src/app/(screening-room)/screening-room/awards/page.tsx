import { redirect } from "next/navigation";
import { Preview } from "../../awards-preview/preview";
import { loadForecast, rehearsalEnabled, viewData, type ForecastQuery } from "../../forecast-data";
import { academyCeremonyUrl, loadOfficialNominees, officialNomineesModeEnabled } from "../../official-nominees";
import { ScreeningRoomFrame } from "../../screening-room-frame";
import { hostedPreviewFixtureEnabled } from "../../hosted-preview-fixture";
import { filmHref, forecastWork } from "../../catalog";
import { safeFilmOrigin } from "../../../../../public/awards-intelligence/screening-room-context.mjs";
import s from "../../awards-preview/preview.module.css";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return { title: "Awards Intelligence", robots: rehearsalEnabled() || hostedPreviewFixtureEnabled()
    ? { index: false, follow: false } : undefined };
}

export default async function Awards({ searchParams }: { searchParams: Promise<ForecastQuery> }) {
  if (officialNomineesModeEnabled()) {
    const official = await loadOfficialNominees();
    return <ScreeningRoomFrame navigation={null}><div className={s.shell}>
      <h1>Best Picture nominees</h1>
      <section className={s.content} aria-label="Academy nominations">
        {official ? <ul>{official.titles.map(title => <li key={title}>{title}</li>)}</ul>
          : <p>The Academy’s Best Picture list will appear here once we’ve verified the announcement.</p>}
        <p><a href={official?.announcementUrl ?? academyCeremonyUrl}>Official Academy results</a></p>
      </section>
    </div></ScreeningRoomFrame>;
  }
  const [data, query] = await Promise.all([loadForecast("canonical"), searchParams]);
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
