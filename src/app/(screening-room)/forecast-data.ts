import { readFile, realpath } from "node:fs/promises";
import { isAbsolute, join, sep } from "node:path";
import type { PreviewData } from "./awards-preview/preview";
import { buildAwardsDispatch, buildEditorialChanges, buildEditorialStories, displayFilmTitle } from "./awards-preview/editorial-data";
import { buildHostedPreviewFixture, hostedPreviewFixtureEnabled } from "./hosted-preview-fixture";

export type ForecastQuery = { view?: string; film?: string; category?: string };
const experimental = "EXPERIMENTAL_NOT_APPROVED_PUBLIC";

export function rehearsalEnabled() {
  return process.env.NODE_ENV === "development" && process.env.SCREENING_ROOM_V3_REHEARSAL === "1";
}

export async function loadForecast(mode: "private" | "canonical"): Promise<PreviewData | null> {
  if (mode === "canonical" && hostedPreviewFixtureEnabled()) return buildHostedPreviewFixture();
  const publicMode = mode === "canonical" && !rehearsalEnabled();
  const path = publicMode
    ? process.env.SCREENING_ROOM_V3_PUBLIC === "1" && join(process.cwd(), "data/screening-room/approved-forecast.json")
    : process.env.NODE_ENV === "development" && process.env.SCREENING_ROOM_AWARDS_PREVIEW;
  if (!path || !isAbsolute(path)) return null;
  try {
    const resolved = await realpath(path);
    if (resolved.split(sep).includes("public")) return null;
    const data = JSON.parse(await readFile(resolved, "utf8"));
    if (publicMode && (!data.forecast || typeof data.approvedRecord !== "string" ||
        !data.approvedRecord.startsWith("bp-nom-") || data.forecast.recordId !== data.approvedRecord ||
        data.visibility !== "PUBLIC_EXPERIMENTAL")) return null;
    const forecast = publicMode ? data.forecast : data;
    if (forecast.fixture || forecast.contract !== "screening-room-awards-preview-v1"
        || forecast.status !== experimental
        || forecast.model !== "best_picture_nomination_logit_v3"
        || !Array.isArray(forecast.films) || forecast.films.length < 30
        || !forecast.films.every((film: {rank: number; id: string}, index: number) => film.rank === index + 1 && typeof film.id === "string")) return null;
    return forecast;
  } catch {
    return null;
  }
}

export function viewData(data: PreviewData, query: ForecastQuery): PreviewData {
  const editorial = (!query.view || query.view === "forecast") && !query.film;
  const editorialStories = editorial ? (data.fixture ? data.editorialStories ?? [] : buildEditorialStories(data)) : [];
  return { ...data, editorialStories,
    awardsDispatch: editorial ? buildAwardsDispatch(data) : [],
    rankingChanges: editorial && data.stage === "pre_nomination" ? buildEditorialChanges(data, editorialStories) : null,
    history: data.history.map(snapshot => ({ ...snapshot, top: snapshot.top.map(row => ({ ...row, title: displayFilmTitle(row) })) })),
    films: data.films.map(film => ({
      ...film,
      ...(film.id === query.film ? {} : {
        directors: [], overview: null, events: query.view === "history" ? film.events : [],
        changes: {}, drivers: {}, effects: {},
      }),
      title: displayFilmTitle(film),
    })) };
}
