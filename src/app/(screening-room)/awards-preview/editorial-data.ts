import type { PreviewData } from "./preview";

type Film = PreviewData["films"][number];
import { pictureNominationSlots } from "./forecast-display.mjs";
export { pictureNominationSlots };
// Display spellings from the films' official materials, keyed by verified identity.
const displayTitles: Record<string, string> = {
  "tmdb:1422041": "La bola negra", // Spain's ICAA film catalogue
  "tmdb:1457866": "The Further Mis-Adventures of Cliff Booth", // Netflix Tudum
};

export function displayFilmTitle(film: Pick<Film, "id" | "title">) {
  return displayTitles[film.id] ?? film.title;
}

export function buildRankingChanges(data: PreviewData, cutoff: number) {
  const current = data.history.find(record => record.id === data.recordId);
  const previous = data.history.filter(record => record.id !== data.recordId && Date.parse(record.date) < Date.parse(data.generated))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  const ranked = new Map(data.films.map(film => [film.id, film]));
  const prior = new Map(previous?.top.map(row => [row.id, row.rank]));
  // A truncated or mismatched lineup cannot establish entry or departure.
  const completeLineup = (rows: NonNullable<typeof previous>["top"] | undefined) =>
    !!rows && new Set(rows.slice(0, cutoff).map(row => row.id)).size === cutoff
      && rows.slice(0, cutoff).every((row, index) => row.rank === index + 1);
  if (!current || !previous || current.date !== data.generated || !(Date.parse(previous.date) < Date.parse(current.date))
    || !completeLineup(current.top) || !completeLineup(previous.top)
    || current.top.slice(0, cutoff).some(row => ranked.get(row.id)?.rank !== row.rank)) return null;

  const entered = data.films.slice(0, cutoff).filter(film => (prior.get(film.id) ?? Infinity) > cutoff)
    .map(film => ({ id: film.id, title: film.title, before: prior.get(film.id) ??
      (previous.date === data.previous && (film.previousRank ?? 0) > cutoff ? film.previousRank : null),
      after: film.rank, kind: "entered" as const }));
  const departed = previous.top.slice(0, cutoff).filter(row => (ranked.get(row.id)?.rank ?? Infinity) > cutoff)
    .map(row => ({ id: row.id, title: row.title, before: row.rank, after: ranked.get(row.id)?.rank ?? null, kind: "departed" as const }));
  const moved = data.films.slice(0, cutoff).flatMap(film => {
    const before = prior.get(film.id);
    return before && before <= cutoff && Math.abs(before - film.rank) >= 3
      ? [{ id: film.id, title: film.title, before, after: film.rank, kind: "moved" as const }] : [];
  }).sort((a, b) => Math.abs(b.before - b.after) - Math.abs(a.before - a.after));
  const contenders = data.films.slice(cutoff).flatMap(film => {
    const before = prior.get(film.id) ?? (previous.date === data.previous ? film.previousRank : null);
    return before && before > cutoff && Math.min(before, film.rank) <= cutoff * 2 && Math.abs(before - film.rank) >= 5
      ? [{ id: film.id, title: film.title, before, after: film.rank, kind: "moved" as const }] : [];
  });
  return { date: previous.date, modelChanged: current.model !== previous.model,
    populationChanged: current.changes?.includes("CANDIDATE_POPULATION_CHANGED"),
    sameExportBaseline: previous.date === data.previous,
    cutoff: previous.cutoff, items: [...entered, ...departed, ...contenders, ...moved] };
}
type Artwork = { url: string; position: string; mobilePosition: string; illustration?: true };
type ArtDirection = { backdrop?: string; position?: string; mobilePosition?: string; rowPosition?: string };

// Overrides must point to a reviewed, text-free TMDb backdrop for this identity.
// The default always comes from the identity-checked forecast export.
const artDirection: Record<string, ArtDirection> = {
  "tmdb:1483525": { position: "53% 44%", mobilePosition: "53% 44%", rowPosition: "center 42%" },
  "tmdb:891621": { position: "54% 48%", mobilePosition: "57% 45%" },
  "tmdb:1368337": { position: "57% 48%", mobilePosition: "62% 44%" },
};

export function filmBackdrop(film: Pick<Film, "id" | "backdrop">, size: "w780" | "w1280" = "w1280"): Artwork | null {
  if (film.id.startsWith("fixture:") && film.backdrop === "/screening-room-preview-fixture.svg") {
    return { url: film.backdrop, position: "center", mobilePosition: "center", illustration: true };
  }
  const direction = artDirection[film.id];
  const candidates = [direction?.backdrop, film.backdrop];
  const path = candidates.find(value => value && /^\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(value));
  return path ? {
    url: `https://image.tmdb.org/t/p/${size}${path}`,
    position: size === "w780" ? direction?.rowPosition ?? "center 46%" : direction?.position ?? "center 46%",
    mobilePosition: direction?.mobilePosition ?? "center 44%",
  } : null;
}

export type EditorialStory = {
  id: string; headline: string; description: string; href: string; linkLabel: string;
  artwork: Artwork | null; artworkTitle?: string;
  source?: string; featuredFilms?: string[];
};

const desks: Record<string, { headline: string; category: string; linkLabel: string; preferredFilm?: string }> = {
  "Golden Globes": { headline: "The Golden Globes weigh in.", category: "motion picture nominations", linkLabel: "Official nominations", preferredFilm: "tmdb:1483525" },
  "Critics Choice": { headline: "Critics Choice names its contenders.", category: "Best Picture nominees", linkLabel: "Official nominations", preferredFilm: "tmdb:891621" },
  AFI: { headline: "AFI chooses its films of the year.", category: "Motion Pictures of the Year", linkLabel: "Official selections", preferredFilm: "tmdb:1368337" },
  "Gotham winner": { headline: "The Gotham winners are in.", category: "competitive film awards", linkLabel: "Official winners" },
  "Gotham nominee": { headline: "The Gotham nominations are in.", category: "competitive film nominations", linkLabel: "Official nominations" },
  PGA: { headline: "The Producers Guild names its contenders.", category: "theatrical feature nominees", linkLabel: "Official nominations" },
};

function matchingFilm(film: Film, source: string, cutoff: string, matchesEvent?: (event: Film["events"][number]) => boolean) {
  return film.events.some(event => {
    const body = source.startsWith("Gotham ") ? "Gotham" : source;
    const type = source === "Gotham winner" ? "winner" : source === "AFI" ? "honoree" : "nominee";
    return event.body === body && (event.kind === type || (type === "honoree" && event.kind === "selection"))
      && (event.used || body === "Gotham") && !!event.available && Date.parse(event.available) <= Date.parse(cutoff)
      && (!matchesEvent || matchesEvent(event));
  });
}

function safeOfficialLink(value?: string) {
  try { return value && new URL(value).protocol === "https:" ? value : null; }
  catch { return null; }
}

function collectedAwards(data: PreviewData) {
  const dayAtCutoff = easternDay(data.cutoff);
  return data.activities.filter(event => event.status === "COLLECTED" && event.observations
    && (!event.event_date || event.event_date <= dayAtCutoff))
    .sort((a, b) => (b.event_date ?? "").localeCompare(a.event_date ?? ""));
}

function easternDay(value: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", dateStyle: "short" }).format(new Date(value));
}

function findAwardArtwork(data: PreviewData, source: string) {
  const relevant = data.films.filter(film => matchingFilm(film, source, data.cutoff) && filmBackdrop(film));
  const film = relevant.find(film => film.id === desks[source]?.preferredFilm) ?? relevant[0];
  return { artwork: film ? filmBackdrop(film) : null, artworkTitle: film?.title };
}

const awardCopy: Record<string, [string, string]> = {
  "Golden Globes": ["Golden Globes nominations", "Best Motion Picture nominees in drama and musical or comedy."],
  "Critics Choice": ["Critics Choice nominations", "The Best Picture nominees."],
  AFI: ["AFI Films of the Year", "The American Film Institute’s film selections."],
  "Gotham nominee": ["Gotham nominations", "Nominees for the competitive film awards."],
  "Gotham winner": ["Gotham winners", "Winners of the competitive film awards."],
  PGA: ["Producers Guild nominations", "The theatrical feature nominees."],
};

type Development = {
  id: string; filmId?: string; title: string; detail: string; supporting?: string; date?: string;
  before?: number | null; after?: number | null; href?: string; artwork?: Artwork | null;
};

const ordinalRules = new Intl.PluralRules("en", { type: "ordinal" });
const ordinalSuffix = { one: "st", two: "nd", few: "rd", other: "th" } as Record<string, string>;
const ordinal = (rank: number) => `${rank}${ordinalSuffix[ordinalRules.select(rank)]}`;

type RankChange = NonNullable<ReturnType<typeof buildRankingChanges>>["items"][number];

function rankContext({ before, after, kind }: RankChange) {
  if (after === null) {
    return { detail: "Leaves the ranked candidate pool", supporting: before === null ? undefined : `Previously ${ordinal(before)}` };
  }
  if (before === null) {
    return { detail: "Enters the predicted top ten", supporting: `Now ${ordinal(after)}` };
  }
  const supporting = `Previously ${ordinal(before)}, now ${ordinal(after)}`;
  if (kind === "entered") return { detail: "Enters the predicted top ten", supporting };
  if (kind === "departed") return { detail: "Falls out of the top ten", supporting };
  if (after === pictureNominationSlots + 1 && before > after) {
    return { detail: "Closes in on the top ten", supporting };
  }
  return { detail: after < before ? "Climbs in the rankings" : "Slips in the rankings", supporting };
}

function developmentsFor(data: PreviewData, stories: EditorialStory[], historical = false) {
  const comparison = buildRankingChanges(data, pictureNominationSlots);
  if (!comparison) return null;
  const { date, modelChanged, populationChanged } = comparison;
  const start = Date.parse(comparison.cutoff);
  const end = Date.parse(data.cutoff);
  const inWindow = (value?: string | null) => !!value && Date.parse(value) > start && Date.parse(value) <= end;
  const sources = new Set(stories.map(story => story.source));
  const coveredFilms = new Set(stories.flatMap(story => story.featuredFilms ?? []));
  const awards: Development[] = [];
  const awardsBodies = new Set<string>();
  for (const activity of collectedAwards(data)) {
    const href = safeOfficialLink(activity.source_url);
    const copy = awardCopy[activity.source];
    if (!href || !copy || activity.completeness !== "COMPLETE" || !activity.event_date || !Number.isFinite(start)
        || activity.event_date < easternDay(comparison.cutoff)) continue;
    const body = activity.source.startsWith("Gotham ") ? "Gotham" : activity.source;
    const recognition = data.films.some(film => matchingFilm(film, activity.source, data.cutoff,
      event => event.date === activity.event_date && inWindow(event.available)));
    if (!recognition && !(activity.event_date > easternDay(comparison.cutoff) && inWindow(activity.retrieved_at))) continue;
    awardsBodies.add(body);
    if (sources.has(activity.source)) continue;
    awards.push({ id: `${activity.source}:${activity.event_date}`, title: copy[0], detail: copy[1],
      date: activity.event_date, href, ...findAwardArtwork(data, activity.source) });
  }
  const festivals: Development[] = [];
  const seenFestival = new Set<string>();
  for (const film of data.films.slice(0, 50)) {
    const event = film.events.find(event => ["AFI", "Cannes", "Venice", "Sundance", "TIFF", "NYFF", "Telluride", "Gotham", "Golden Globes", "Critics Choice", "PGA"].includes(event.body)
      && !awardsBodies.has(event.body) && !sources.has(event.body)
      && ["selection", "prize", "winner", "nominee", "honoree"].includes(event.kind)
      && inWindow(event.available) && event.date && event.date >= easternDay(comparison.cutoff)
      && event.date <= easternDay(data.cutoff) && !!safeOfficialLink(event.source ?? undefined));
    if (!event) continue;
    const descriptor: Record<string, string> = { selection: "Selection", nominee: "Nomination", prize: "Prize", winner: "Win", honoree: "Honoree" };
    const key = `${event.body}:${event.category}:${event.date}`;
    if (seenFestival.has(key)) continue;
    seenFestival.add(key);
    festivals.push({ id: film.id, filmId: film.id, title: displayFilmTitle(film), date: event.date!,
      detail: `${event.body} · ${event.category} ${descriptor[event.kind].toLowerCase()}` });
  }
  const eligibility = historical ? [] : data.films.slice(0, 30).filter(film => film.admissionChanged).map(film => ({
    id: film.id, filmId: film.id, title: displayFilmTitle(film),
    detail: film.review ? "Qualifying-release review started" : "Qualifying-release review flag cleared",
  }));
  const newCandidates: Development[] = !historical && comparison.sameExportBaseline && populationChanged
    ? data.films.slice(0, pictureNominationSlots * 2).filter(film => film.newlyRanked && !coveredFilms.has(film.id))
      .map(film => ({ id: film.id, filmId: film.id, title: displayFilmTitle(film),
        detail: "Joins the ranked candidate pool", supporting: `Now ${ordinal(film.rank)}` })) : [];
  const ranks = comparison.items.filter(move => (!historical || move.after !== null) && !coveredFilms.has(move.id) && (move.kind !== "moved" || (
    move.before !== null && move.after !== null && Math.abs(move.before - move.after) >= 5)))
    .sort((a, b) => {
      const relevance = (move: RankChange) => move.after === null ? 3 :
        move.kind !== "moved" ? 0 : move.after <= pictureNominationSlots + 2 ? 1 : 2;
      return relevance(a) - relevance(b)
        || Math.abs((a.after ?? a.before!) - pictureNominationSlots) - Math.abs((b.after ?? b.before!) - pictureNominationSlots);
    })
    .map(move => ({
      id: move.id, filmId: move.id, title: displayFilmTitle(move), before: move.before, after: move.after,
      ...rankContext(move),
    }));
  const items: Development[] = [...awards, ...eligibility, ...festivals, ...newCandidates, ...ranks]
    .filter((entry, index, all) => all.findIndex(other => other.id === entry.id) === index).slice(0, 5);
  return { date, through: data.generated, modelChanged, populationChanged, items };
}

export function buildEditorialChanges(data: PreviewData, stories: EditorialStory[]) {
  const current = developmentsFor(data, stories);
  const active = data.history.find(row => row.id === data.recordId);
  const previous = data.history.find(row => row.date === current?.date);
  const identityOnly = active?.changes?.includes("CANONICAL_IDENTITY_CORRECTION") && Boolean(previous && active?.cutoff === previous.cutoff);
  if (current?.items.length && !identityOnly) return current;

  const films = new Map(data.films.map(film => [film.id, film]));
  const prior = data.history.filter(row => Date.parse(row.date) < Date.parse(data.generated))
    .sort((a,b) => Date.parse(b.date) - Date.parse(a.date));
  for (const [index, snapshot] of prior.entries()) {
    const baseline = prior[index + 1];
    if (!baseline || snapshot.model !== baseline.model || !Number.isFinite(Date.parse(snapshot.cutoff)) ||
        Date.parse(snapshot.cutoff) <= Date.parse(baseline.cutoff)) continue;
    const rows = snapshot.top.flatMap(row => {
      const film = films.get(row.id);
      return film ? [{ ...film, ...row, previousRank: null }] : [];
    });
    if (rows.length !== snapshot.top.length) continue;
    const historical = developmentsFor({ ...data, films: rows, recordId: snapshot.id,
      generated: snapshot.date, cutoff: snapshot.cutoff, previous: baseline.date }, [], true);
    if (historical?.items.length) return historical;
  }
  return current ? { ...current, items: [] } : null;
}

export function buildAwardsDispatch(data: PreviewData) {
  return collectedAwards(data).map((activity, index) => {
    const [headline, description] = awardCopy[activity.source] ?? [activity.source, activity.scope ?? ""];
    const art = index < 2 && activity.completeness === "COMPLETE" && activity.event_date
      ? findAwardArtwork(data, activity.source) : { artwork: null, artworkTitle: undefined };
    return { source: activity.source, date: activity.event_date, headline, description,
      href: safeOfficialLink(activity.source_url), ...art };
  });
}

export function buildEditorialStories(data: PreviewData): EditorialStory[] {
  const current = data.history.find(entry => entry.id === data.recordId);
  const previous = data.history.find(entry => entry.date === data.previous && entry.model === current?.model);
  const entrants = previous ? data.films.slice(0, 10).filter(film => !previous.top.slice(0, 10).some(row => row.id === film.id)) : [];

  const activities = collectedAwards(data).filter(event =>
    event.completeness === "COMPLETE" && event.event_date && Object.hasOwn(desks, event.source));

  return activities.flatMap(activity => {
    const desk = desks[activity.source];
    const sourceUrl = safeOfficialLink(activity.source_url);
    const isLatest = activities[0] === activity;
    const hasRankingStory = activity.source === "Golden Globes" && isLatest && entrants.length > 0
      && current?.changes.length === 1 && current.changes[0] === "NEW_AWARDS_OR_FESTIVAL_EVIDENCE"
      && data.films.every(film => (film.changes.new_evidence ?? []).every(event => event.body === activity.source)
        && !film.changes.source_corrections?.length && !film.admissionChanged)
      && entrants.every(film => film.changes.new_evidence?.some(event => event.body === activity.source)
        && !film.admissionChanged);

    if (!sourceUrl && !hasRankingStory) return [];
    return [{
      id: `${activity.source}:${activity.event_date}`,
      headline: hasRankingStory ? "The Globes shake up the race." : desk.headline,
      description: hasRankingStory
        ? `${new Intl.ListFormat("en").format(entrants.map(film => film.title))} ${entrants.length === 1 ? "enters" : "enter"} the predicted Best Picture lineup.`
        : `The official list includes ${activity.observations} ${desk.category}.`,
      href: hasRankingStory ? "#ranking-changes" : sourceUrl!,
      linkLabel: hasRankingStory ? "Ranking changes" : desk.linkLabel,
      source: activity.source,
      featuredFilms: hasRankingStory ? entrants.map(film => film.id) : [],
      ...findAwardArtwork(data, activity.source),
    }];
  }).slice(0, 3);
}
