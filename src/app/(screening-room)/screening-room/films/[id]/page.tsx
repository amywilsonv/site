import { ProfileArtwork } from "./profile-artwork";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { cache } from "react";
import { EmbeddedFilmForecast } from "../../../awards-preview/preview";
import { collectRecognition, first, loadWork, relatedRecognition, sourceUrl, tmdbArt, type Query, type Recognition } from "../../../catalog";
import { loadForecast } from "../../../forecast-data";
import { loadFestivalSignals } from "../../../festival-evidence-data";
import { recognitionLabels as festivalLabels } from "../../../festival-highlights.mjs";
import { collectionHref, collectionsForWork, findCollection } from "../../../editorial-collections";
import recommendationManifest from "../../../../../../data/screening-room/discover-recommendations.json";
import { recommendationEvidence, reviewDate } from "../../../discover-recommendation-policy.mjs";
import { ScreeningRoomBreadcrumb, ScreeningRoomFrame } from "../../../screening-room-frame";
import { filmReturn, safeFilmOrigin } from "../../../../../../public/awards-intelligence/screening-room-context.mjs";
import s from "../../catalog.module.css";

export const dynamic = "force-dynamic";
const profileView = cache(async (id: string) => {
  const forecastData = await loadForecast("canonical");
  return { work: await loadWork(id, forecastData), forecastData };
});
type Props = { params: Promise<{ id: string }>; searchParams: Promise<Query> };
const workId = (segment: string) => segment.replace(/%3a/gi, ":");

export async function generateMetadata({ params }: Props) {
  const { work } = await profileView(workId((await params).id));
  return { title: work?.entry?.title || work?.forecast?.title || "Film profile" };
}

const statuses: Record<string, string> = {
  nominee: "Nomination", winner: "Win", selection: "Selection", prize: "Prize", honoree: "Honoree",
};

function RecognitionGroups({ events }: { events: Recognition[] }) {
  const groups = new Map<string, Recognition[]>();
  for (const event of events) groups.set(event.body, [...(groups.get(event.body) || []), event]);
  if (!groups.size) return <p className={s.muted}>No linked recognition in this catalog.</p>;
  return [...groups].map(([body, rows]) => <details className={s.recognition} open={groups.size <= 3 && rows.length <= 5} key={body}>
    <summary>{body} · {rows.length} {rows.length === 1 ? "result" : "results"}</summary>
    <ul>{rows.map((event, index) => {
      const link = sourceUrl(event.source);
      return <li key={index}>
        <strong>{statuses[event.kind] || "Recognition"}</strong> · {event.category}
        {event.date ? ` · ${event.date.slice(0, 10)}` : event.edition ? ` · ${event.edition} edition` : ""}
        {!!event.recipients?.length && ` · ${event.recipients.join(", ")}`}
            {event.participants?.map(person => ` · ${person.name} (${person.role})`)}
        {event.participant && ` · ${event.participant}`}
        {link && <> · <a href={link}>Source</a></>}
      </li>;
    })}</ul>
  </details>);
}

function backLink(query: Query) {
  const value = safeFilmOrigin(first(query.back));
  const origin = new URL(value || "/screening-room/", "https://screening-room.local");
  const collection = findCollection(origin.pathname.split("/")[3] || first(query.collection));
  if (collection && (!value || origin.pathname.startsWith("/screening-room/collections/"))) {
    return { href: value ? filmReturn(value) : `${collectionHref(collection.id)}#films`, label: collection.title };
  }
  if (value && (origin.pathname === "/screening-room/awards" || origin.hash === "#awards-intelligence")) {
    return { href: filmReturn(value), label: "Awards Intelligence" };
  }
  if (value && (origin.searchParams.get("category") === "festivals" || origin.searchParams.has("festival")
      || origin.pathname.startsWith("/screening-room/festivals") || ["#festival-radar", "#festival-circuit"].includes(origin.hash))) {
    return { href: filmReturn(value), label: "Festival Circuit" };
  }
  if (value && origin.pathname.startsWith("/screening-room/library")) return { href: filmReturn(value), label: "Film Library" };
  if (value && origin.pathname === "/screening-room") {
    if (origin.hash === "#find-a-film") return { href: filmReturn(value), label: "Find a Film" };
    return { href: filmReturn(value), label: origin.searchParams.has("explore") ? "In the Spotlight" : "Discover" };
  }
  const from = first(query.from);
  if (from === "awards") return { href: "/screening-room/awards", label: "Awards Intelligence" };
  if (from === "festival") return { href: "/screening-room/library?category=festivals", label: "Festival Circuit" };
  if (from === "discover") return { href: "/screening-room/?sr_restore=1#discover", label: "Discover" };
  if (from === "home") return { href: "/screening-room/", label: "Discover" };
  if (from === "about") return { href: "/screening-room/#about", label: "About the Screening Room" };
  return { href: "/screening-room/library", label: "Film Library" };
}

export default async function Film({ params, searchParams }: Props) {
  const [{ id: segment }, query] = await Promise.all([params, searchParams]);
  const id = workId(segment);
  const { work, forecastData } = await profileView(id);
  if (!work) notFound();
  const { entry, historical, forecast, profile } = work;
  const identity = profile?.film_identity;
  const title = entry?.title || forecast?.title || "";
  const year = entry?.year || forecast?.year;
  const runtime = identity?.runtime || historical?.runtime || forecast?.runtime;
  const poster = tmdbArt(entry?.poster || forecast?.poster);
  const backdrop = tmdbArt(identity?.backdrop || historical?.backdrop || forecast?.backdrop, "w1280");
  const directors = historical?.directors.join(", ") || profile?.talent?.director || forecast?.directors.join(", ");
  const cast = profile?.talent?.principal_cast || historical?.cast || [];
  const release = identity?.release_date || historical?.releaseDate;
  const related = relatedRecognition(id, forecastData);
  // Reviewed recipient assertions enrich matched observations by source and outcome.
  const events = collectRecognition([
    ...related.map(row => {
      const event = forecast?.events.find(candidate => candidate.source === row.source && candidate.kind === row.kind &&
        candidate.category === row.category && candidate.body === row.body);
      return { ...row, participants: event?.participants };
    }),
    ...(forecast?.events || []).filter(event => !related.some(row =>
      row.source === event.source && row.kind === event.kind && row.category === event.category && row.body === event.body)),
    ...(historical?.recognition || []),
  ], profile?.festival?.festival_history || entry?.festivals || []);
  const rating = profile?.ratings?.tmdb;
  const vote = rating?.vote_average ?? rating?.rating;
  const hasRating = rating?.status === "rated" && rating.retrieved_at && typeof vote === "number" && vote > 0 && rating.vote_count;
  const evidence = recommendationEvidence(recommendationManifest, entry?.id ?? id, reviewDate());
  const festivalSignals = (await loadFestivalSignals(entry?.id ?? id, reviewDate(), (await headers()).get("host")))
    .filter(row => !evidence.observations.some(known => known.url === row.source.url && known.category === row.category));
  const reviewedRelease = recommendationManifest.films.some(film => film.id === (entry?.id ?? id) && film.releases.length);
  const releaseLabels: Record<string, string> = { theatrical: "Theatrical", subscription: "Subscription debut", digital: "Digital release", disc: "Disc edition" };
  const recognitionLabels: Record<string, string> = {
    "critics-association": "Critics’ association award", "critics-poll": "Critics’ poll",
    "festival-critics": "Festival critics’ prize", "festival-jury": "Festival jury prize", "film-award": "Film award",
    "honor": "Honor", "approval-percentage": "Review approval percentage",
  };
  const showForecast = forecast && forecastData && (forecast.history.length > 0 || forecast.rank > 0);
  const back = backLink(query);
  const collections = collectionsForWork(id);
  return <ScreeningRoomFrame navigation={null} active={back.label === "Awards Intelligence" ? "awards" : "discover"}>
    <article className={s.work}>
      <ScreeningRoomBreadcrumb parent={back} current={title} />
      <header className={s.workHero}>
        {backdrop && <ProfileArtwork className={s.workBackdrop} src={backdrop} alt="" width={1280} height={720} />}
        <div className={s.workHeroCopy}>
          <h1>{title}</h1>
          {[year, runtime && `${runtime} min`, entry?.genres.join(" · ")].filter(Boolean).length > 0 &&
            <p>{[year, runtime && `${runtime} min`, entry?.genres.join(" · ")].filter(Boolean).join(" · ")}</p>}
        </div>
      </header>
      <nav className={s.workNav} aria-label="Film sections">
        <a href="#overview">Overview</a><a href="#recognition">Recognition</a>
        {showForecast && <a href="#forecast">Oscar forecast</a>}
      </nav>
      <section id="overview" className={s.workSection} aria-labelledby="overview-title">
        <h2 id="overview-title">Overview</h2>
        <div className={s.overviewGrid}>
          {poster && <ProfileArtwork className={s.detailPoster} src={poster} alt="" width={152} height={228} loading="lazy" />}
          <div>

            <dl className={s.facts}>
              {directors && <div><dt>Directed by</dt><dd>{directors}</dd></div>}
              {!!cast.length && <div><dt>Principal cast</dt><dd>{cast.join(", ")}</dd></div>}
              {evidence.releases.length ? <div><dt>Verified U.S. release dates</dt><dd><ul>
                {evidence.releases.map(row => <li key={`${row.kind}-${row.date}-${row.source}`}>
                  {releaseLabels[row.kind] || row.kind} · <time dateTime={row.date}>{row.date}</time>
                  {row.status === "scheduled" && " (scheduled)"}{row.locality && ` · ${row.locality}`}
                  {" · "}<a href={row.url}>{row.publisher}</a>
                </li>)}
              </ul></dd></div> : !reviewedRelease && release && <div><dt>Date on record</dt><dd>{release}</dd></div>}
              <div><dt>Audience</dt><dd>{hasRating
                ? <>TMDb {vote.toFixed(1)}/10 · {rating.vote_count?.toLocaleString("en-US")} votes · checked {rating.retrieved_at}
                  {sourceUrl(rating.source_url) && <> · <a href={sourceUrl(rating.source_url)}>Source</a></>}</>
                : "No verified, dated rating with a vote count."}</dd></div>
              <div><dt>Critic scores</dt><dd>Unavailable in this catalog. See Recognition for sourced critics’ awards where available.</dd></div>
              <div><dt>Viewing availability</dt><dd>{evidence.availability.length ? <ul>
                {evidence.availability.map(row => <li key={`${row.source}-${row.kind}`}>
                  <a href={row.url}>{row.publisher}</a> · {row.territory} · checked {row.checked}
                </li>)}
              </ul> : "Current availability is unverified."}</dd></div>
            </dl>
            {entry?.profileId && <p><a href={`/awards-intelligence/film.html?${new URLSearchParams({ id: entry.profileId, legacy: "1" })}`}>
              View the original developments, box office and media panels
            </a></p>}
          </div>
        </div>
      </section>
      <section id="recognition" className={s.workSection} aria-labelledby="recognition-title">
        <h2 id="recognition-title">Recognition</h2>
        {id.startsWith("forecast:unresolved:") && <p className={s.muted}>This forecast record has no verified match to another catalog profile.</p>}
        {evidence.observations.length > 0 && <>
          <h3>Discover evidence</h3>
          <ul>{evidence.observations.map(row => <li key={row.id}>
            <strong>{row.category}</strong> · {recognitionLabels[row.kind] || row.kind} · {statuses[row.outcome] || row.outcome}
            {row.recipient && ` · ${row.recipient}`} · <time dateTime={row.date}>{row.date}</time> · <a href={row.url}>{row.publisher}</a>
          </li>)}</ul>
        </>}
        {festivalSignals.length > 0 && <>
          <h3>Festival evidence · Private review</h3>
          <ul>{festivalSignals.map(row => <li key={`${row.edition}:${row.id}`}>
            <strong>{row.label}</strong>{festivalLabels[row.kind] && ` · ${festivalLabels[row.kind]}`}
            {" · "}<a href={row.source.url}>{row.source.publisher}</a>
          </li>)}</ul>
        </>}
        {(events.length > 0 || evidence.observations.length === 0) && <RecognitionGroups events={events} />}
      </section>
      {showForecast && <section id="forecast" className={s.workSection} aria-labelledby="forecast-title">
        <h2 id="forecast-title">Oscar forecast</h2>
        <p className={s.muted}>Experimental Best Picture nomination forecast · {forecastData.generated.slice(0, 10)}.
          Rankings reflect the published record.</p>
        <EmbeddedFilmForecast film={forecast} history={forecastData.history} previous={forecastData.previous} />
      </section>}
      {collections.length > 0 && <section className={s.workSection} aria-labelledby="collections-title">
        <h2 id="collections-title">Editorial Collections</h2>
        <ul>{collections.map(collection => <li key={collection.id}>
          <a href={collectionHref(collection.id)}>{collection.title}</a>
        </li>)}</ul>
      </section>}
      {historical && "identitySource" in historical && <p className={s.attribution}>
        <a href={sourceUrl(historical.identitySource)}>Film identity source</a>
      </p>}
      {(poster || backdrop || hasRating || historical) && <p className={s.attribution}>
        Film data and imagery from <a href={entry?.tmdb ? `https://www.themoviedb.org/movie/${entry.tmdb}` : "https://www.themoviedb.org/"}>TMDb</a>.
        This product uses the TMDb API but is not endorsed or certified by TMDb.
      </p>}
    </article>
  </ScreeningRoomFrame>;
}
