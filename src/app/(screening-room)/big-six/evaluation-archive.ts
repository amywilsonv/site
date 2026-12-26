import { filmHref, forecastWork, tmdbArt } from "../catalog";
import { displayFilmTitle } from "../awards-preview/editorial-data";
import type { PreviewData } from "../awards-preview/preview";
import type { Review } from "./contract";
import type { FilmCard } from "./presentation";

export const archiveHref = "/screening-room/awards/nomination-forecast";

export function sealedEvaluation(data: Review, forecast: PreviewData | null) {
  const evaluation = data.evaluation;
  if (!evaluation || !forecast || forecast.fixture || forecast.stage !== "pre_nomination") return null;
  const announced = data.milestones.find(item => item.checkpoint === "nomination_day");
  const sealedAt = Date.parse(evaluation.at);
  const clean = (title: string) => title.normalize("NFKC").trim();
  if (!announced || !Number.isFinite(sealedAt) || Date.parse(forecast.generated) !== sealedAt
    || sealedAt >= Date.parse(announced.at)) return null;
  const expected = forecast.films.slice(0, evaluation.forecast.length);
  if (expected.length !== 10 || !expected.every((film, i) =>
    [film.title, displayFilmTitle(film)].some(title => clean(title) === clean(evaluation.forecast[i])))) return null;

  const picture = data.categories.find(race => race.id === "best_picture");
  if (!picture) return null;
  const work = (id: string) => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) ? `registry:${id}`
    : id.startsWith("registry:") ? id : forecastWork(id, forecast.recordId);
  const top = new Set(expected.map(film => work(film.id)));
  const filmsByWork = new Map(forecast.films.map(film => [work(film.id), film]));
  const actual = new Map(picture.nominees.map(n => [work(n.filmId), n]));
  if (actual.size !== 10 || top.size !== 10) return null;
  const correct = expected.filter(film => actual.has(work(film.id)));
  const misses = expected.filter(film => !actual.has(work(film.id)));
  const surprises = [...actual].filter(([id]) => !top.has(id));
  const correctTitles = correct.map(film => actual.get(work(film.id))!.title);
  const missedTitles = misses.map(film => evaluation.forecast[film.rank - 1]);
  const unexpectedTitles = surprises.map(([, nominee]) => nominee.title);
  const same = (given: string[], computed: string[]) =>
    JSON.stringify(given.map(clean).sort()) === JSON.stringify(computed.map(clean).sort());
  if (!same(evaluation.correct, correctTitles) || !same(evaluation.missed, missedTitles)
    || !same(evaluation.unexpected, unexpectedTitles)) return null;
  const cards: FilmCard[] = [
    ...[...actual].map(([work, nominee]) => {
      const prior = filmsByWork.get(work);
      return { title: nominee.title, poster: nominee.art.poster || tmdbArt(prior?.poster),
        profile: nominee.profile || (prior || work.startsWith("registry:") ? filmHref(work) : undefined), rank: prior?.rank ?? 0 };
    }),
    ...misses.map(film => ({ title: evaluation.forecast[film.rank - 1],
      poster: tmdbArt(film.poster), profile: filmHref(work(film.id)), rank: film.rank })),
  ];
  return { cards, forecast };
}
