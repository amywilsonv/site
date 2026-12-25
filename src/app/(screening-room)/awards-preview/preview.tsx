"use client";

import Link from "next/link";
import { Newsreader } from "next/font/google";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ScreeningRoomFrame } from "../screening-room-frame";
import { EditorialFeature, EditorialStill } from "./editorial-feature";
import { filmBackdrop, pictureNominationSlots, type buildAwardsDispatch, type buildEditorialChanges, type EditorialStory } from "./editorial-data";
import { PosterStrip } from "./poster-strip";
import { fixtureArtwork } from "../hosted-preview-fixture";
import type { ForecastQuery } from "../forecast-data";
import { bestPictureLeaders, shortUpdate } from "./forecast-display.mjs";
import e from "./editorial.module.css";
import s from "./preview.module.css";

const editorialSerif = Newsreader({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--editorial-serif" });

type Event = { body: string; category: string; kind: string; date: string | null; available: string | null; source: string | null; used: boolean; recipients?: string[]; participants?: { name: string; role: string }[] };
type Film = { id: string; title: string; rank: number; poster: string | null; backdrop: string | null;
  runtime: number | null; year: string | null; directors: string[]; overview: string | null; review: boolean;
  previousRank: number | null; newlyRanked: boolean; events: Event[]; history: [string, number][];
  admissionChanged: boolean;
  changes: { new_evidence?: {body: string; category: string}[]; source_corrections?: unknown[] };
  effects: { before_rank?: number; after_rank?: number }; drivers: Record<string, string[]> };
type Snapshot = { id: string; date: string; cutoff: string; model: string; changes: string[]; top: { id: string; title: string; rank: number }[] };
type Activity = { source: string; event_date?: string; status: string; observations?: number; scope?: string; source_url?: string;
  completeness?: string; access?: string; retrieved_at?: string };
export type PreviewData = {
  fixture?: true;
  recordId: string;
  lastSuccessfulCheck?: string | null;
  editorialStories?: EditorialStory[];
  awardsDispatch?: ReturnType<typeof buildAwardsDispatch>;
  rankingChanges?: ReturnType<typeof buildEditorialChanges>;
  stage?: "pre_nomination" | "post_nomination" | "post_ceremony";
  season?: number;
  contract: string; status: string; cutoff: string; generated: string; collected: string; previous: string | null;
  films: Film[]; history: Snapshot[]; activities: Activity[]; model: string; metrics: Record<string, number>;
};
const categories = [
  { id: "picture", label: "Best Picture", subject: "film", cutoff: pictureNominationSlots, available: true },
  { id: "director", label: "Best Director", subject: "director", cutoff: 5 },
  { id: "actor", label: "Best Actor", subject: "performance", cutoff: 5 },
  { id: "actress", label: "Best Actress", subject: "performance", cutoff: 5 },
  { id: "supporting-actor", label: "Best Supporting Actor", subject: "performance", cutoff: 5 },
  { id: "supporting-actress", label: "Best Supporting Actress", subject: "performance", cutoff: 5 },
];
const date = (value: string) => new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York",
}).format(new Date(value.length === 10 ? value + "T12:00:00-05:00" : value));
const datetime = (value: string) => new Intl.DateTimeFormat("en-US", {
  month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short",
}).format(new Date(value));
const programmeMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const filmUrl = (path: string, id: string, back = path) => `${path}?${new URLSearchParams({
  film: id, back,
})}`;
const image = (path: string | null, size: string) => path === fixtureArtwork ? path :
  path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined;
const resultLabels: Record<string, string> = { nominee: "Nominated", winner: "Won", selection: "Selected", honoree: "Selected", prize: "Prize" };
const changeLabels: Record<string, string> = {
  MODEL_VERSION_CHANGED: "Forecast methodology updated",
  CANONICAL_IDENTITY_CORRECTION: "Duplicate film profiles consolidated. Any rank renumbering reflects the corrected candidate list.",
  CANDIDATE_POPULATION_CHANGED: "Candidate list or eligibility updated",
  NEW_AWARDS_OR_FESTIVAL_EVIDENCE: "New awards or festival evidence",
  SOURCE_EVIDENCE_CORRECTED_OR_BACKFILLED: "Source information corrected or added",
  FEATURES_OR_EVIDENCE_AVAILABILITY_CHANGED: "Forecast information updated",
};

function Poster({ film, large = false, editorial = false }: {film: Film; large?: boolean; editorial?: boolean}) {
  const [broken, setBroken] = useState(false);
  const checkImage = useCallback((element: HTMLImageElement | null) => {
    if (element?.complete && element.naturalWidth === 0) setBroken(true);
  }, []);
  return <span className={large ? s.largePoster : s.poster}>
    {!broken && film.poster ? (
      // Cached, identity-checked TMDb paths. The CDN derivative is already sized.
      // eslint-disable-next-line @next/next/no-img-element
      <img ref={checkImage} src={image(film.poster, large ? "w342" : editorial ? "w154" : "w92")} alt="" width={large ? 152 : 34}
        height={large ? 228 : 51} loading={large || film.rank <= 10 ? "eager" : "lazy"} onError={() => setBroken(true)} />
    ) : <span aria-hidden="true">◫</span>}
  </span>;
}

function Movement({ rank, previousRank, newlyRanked, hideUnchanged }: Pick<Film, "rank" | "previousRank"> &
  { newlyRanked?: boolean; hideUnchanged?: boolean }) {
  if (newlyRanked) return <span className={s.neutral}>Newly ranked</span>;
  if (previousRank === null) return null;
  const delta = previousRank - rank;
  if (!delta && hideUnchanged) return null;
  return <span className={delta > 0 ? s.up : delta < 0 ? s.down : s.neutral}
    aria-label={delta ? `${delta > 0 ? "Up" : "Down"} ${Math.abs(delta)} ranks` : "No rank change"}>
    {delta > 0 ? `↑ ${delta}` : delta < 0 ? `↓ ${-delta}` : "—"}
  </span>;
}

type RankingChange = NonNullable<PreviewData["rankingChanges"]>["items"][number];

function Row({ film, change }: { film?: Film; change?: RankingChange }) {
  const path = usePathname();
  if (!film && !change) return null;
  const still = film ? filmBackdrop(film, "w780") : change?.artwork;
  const title = film?.title ?? change!.title;
  const className = change ? `${s.row} ${e.nomineeRow}` : s.row;
  const style = still ? {"--still": `url("${still.url}")`, "--still-position": still.position} as CSSProperties : undefined;
  const body = <>
    {!change && <span className={s.rank}>{String(film!.rank).padStart(2, "0")}</span>}
    {film ? <Poster film={film} editorial={!!change} />
      : <span className={`${s.poster} ${e.eventThumb}`} aria-hidden="true">{!still && "◫"}</span>}
    <span className={s.rowTitle}><strong>{title}</strong>
      {change && <>
        <span className={e.changeLabel}>{change.detail}</span>
        {(change.supporting || change.date) && <span className={e.changeSupporting}>
          {change.supporting}{change.supporting && change.date && " · "}
          {change.date && <time dateTime={change.date}>{date(change.date)}</time>}
        </span>}
      </>}
      {film?.review && <span className={s.review}>Eligibility under review</span>}</span>
    {!change && film && <>
      <span className={e.movement}><Movement rank={film.rank} previousRank={film.previousRank} newlyRanked={film.newlyRanked} /></span>
      <span className={s.chevron} aria-hidden="true">›</span>
    </>}
  </>;
  return film ? <a className={className} href={filmUrl(path, film.id)} data-sr-film="awards" style={style}>{body}</a>
    : change?.href ? <a className={className} href={change.href} style={style}>{body}</a> : <div className={className}>{body}</div>;
}

function CategoryNav({ active }: { active: string }) {
  const path = usePathname();
  return <nav className={s.categories} aria-label="Oscar category">
    {categories.map(c => <Link href={`${path}?category=${c.id}`} prefetch={false} key={c.id}
      data-available={Boolean(c.available)} aria-current={active === c.id ? "page" : undefined}>{c.label}</Link>)}
  </nav>;
}

function GalleryFilm({ film, copy = false }: { film: Film; copy?: boolean }) {
  const path = usePathname();
  return <a href={filmUrl(path, film.id)} data-sr-film="awards" className={e.galleryFilm} tabIndex={copy ? -1 : undefined}>
    <span className={e.galleryRank}><span className="sr-only">Rank </span>{film.rank}</span>
    <Poster film={film} large />
    <span className={e.galleryTitle}>{film.title}</span>
    <Movement rank={film.rank} previousRank={film.previousRank} newlyRanked={film.newlyRanked} hideUnchanged />
    {film.review && <span className={s.review}>Eligibility under review</span>}
  </a>;
}

function NominationSections({ data, cutoff, filters }: {data: PreviewData; cutoff: number; filters: ForecastQuery}) {
  const sections = useRef<HTMLDivElement>(null);
  const rankings = useRef<HTMLDetailsElement>(null);
  const [term, setTerm] = useState(typeof filters.rankedSearch === "string" ? filters.rankedSearch.slice(0, 120) : "");
  const [limit, setLimit] = useState(Math.max(0, Math.min(data.films.length, Number(filters.rankedLimit) || 0)));
  const query = term.trim().toLocaleLowerCase();
  const bubbleEnd = cutoff * 2;
  const matches = query ? data.films.filter(f => f.title.toLocaleLowerCase().includes(query)) : data.films;
  const visible = limit || (query ? 50 : 30);
  const recent = data.awardsDispatch ?? [];
  const upcoming = data.activities.filter(a => a.status === "ANNOUNCED_FUTURE" && a.event_date)
    .sort((a, b) => a.event_date!.localeCompare(b.event_date!));
  const unavailable = data.activities.filter(a => ["FAILED", "RESULTS_UNAVAILABLE"].includes(a.status));

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches || !sections.current || !("IntersectionObserver" in window)) return;
    const gallery = sections.current.querySelector(`.${e.posterGallery}`);
    if (gallery && gallery.getBoundingClientRect().top >= window.innerHeight) gallery.classList.add(e.posterPending);
    const observer = new IntersectionObserver(entries => {
      entries.filter(entry => entry.isIntersecting).forEach(({ target }) => {
        observer.unobserve(target);
        if (!motion.matches && (target !== gallery || target.classList.contains(e.posterPending))) target.classList.add(e.revealed);
        target.classList.remove(e.posterPending);
      });
    }, { threshold: .12 });
    sections.current.querySelectorAll("[data-editorial-reveal]").forEach(element => observer.observe(element));
    return () => {
      observer.disconnect();
      gallery?.classList.remove(e.posterPending);
    };
  }, []);

  useEffect(() => {
    function openRankings() {
      if (location.hash !== "#full-rankings" || !rankings.current) return;
      rankings.current.open = true;
      if (!new URLSearchParams(location.search).has("sr_return")) rankings.current.scrollIntoView();
    }
    openRankings();
    window.addEventListener("hashchange", openRankings);
    return () => window.removeEventListener("hashchange", openRankings);
  }, []);

  return <div ref={sections} className={e.afterword}>
    <section className={e.bubble} aria-labelledby="predicted-title">
      <h2 id="predicted-title" className={e.sectionTitle}>Predicted nominees</h2>
      {data.previous && data.previous !== data.rankingChanges?.date &&
        <p className={e.comparison}>Poster rank changes compare with the same-model forecast from {shortUpdate(data.previous)}.</p>}
      <ol className={e.posterGallery} data-editorial-reveal>
        {bestPictureLeaders(data.films).map((film, index) => <li key={film.id}
          style={{"--entry-delay": `${index * 45}ms`} as CSSProperties}><GalleryFilm film={film} /></li>)}
      </ol>
    </section>
    <section className={`${e.bubble} ${e.bubbleStrip}`} aria-labelledby="bubble-title">
      <h2 id="bubble-title" className={e.sectionTitle}>On the bubble</h2>
      <PosterStrip start={cutoff + 1}>
        {copy => data.films.slice(cutoff, bubbleEnd).map(film =>
          <li key={film.id} aria-hidden={copy || undefined}><GalleryFilm film={film} copy={copy} /></li>)}
      </PosterStrip>
      <details id="full-rankings" ref={rankings} open={filters.rankings === "open" || undefined}
        data-limit={limit} className={e.rankingsDisclosure}>
        <summary>View all rankings</summary>
        <label className={s.search}>Search all ranked films<input type="search" value={term} onChange={event => {setTerm(event.target.value); setLimit(0);}} /></label>
        <p className={s.small} aria-live="polite">{query
          ? matches.length ? `Showing ${Math.min(visible, matches.length)} of ${matches.length}` : "No ranked films match."
          : `Ranks 1–${Math.min(visible, matches.length)}`}</p>
        <ul className={`${s.ranking} ${e.fullRankings}`}>{matches.slice(0, visible).map(film => <li key={film.id}><Row film={film} /></li>)}</ul>
        {visible < matches.length && <button type="button" onClick={() => setLimit(visible + 50)}>Show more films</button>}
      </details>
    </section>
    <section className={e.dispatch} aria-labelledby="dispatch-title">
      <h2 id="dispatch-title" className={e.sectionTitle}>Recent awards</h2>
      {recent.length ? <>
        <div className={e.dispatchLeads} data-editorial-reveal>
          {recent.slice(0, 2).map(award => <article key={`${award.source}:${award.date}`} className={e.dispatchLead}>
            {award.artwork && <div className={e.dispatchStill}>
              <EditorialStill artwork={award.artwork} artworkTitle={award.artworkTitle} />
            </div>}
            {award.date && <time dateTime={award.date}>{date(award.date)}</time>}
            <h3>{award.headline}</h3>
            {award.description && <p>{award.description}</p>}
            {award.href && <a href={award.href}>Official announcement</a>}
          </article>)}
        </div>
        {recent.length > 2 && <ol className={e.dispatchStrip} aria-label="Earlier awards">
          {recent.slice(2).map(award => {
            const heading = <>
              {award.date && <time dateTime={award.date}>{date(award.date)}</time>}
              <h3>{award.headline}</h3>
            </>;
            return <li key={`${award.source}:${award.date}`}>
              {award.href ? <a href={award.href} className={e.dispatchEntry}>
                {heading}<span>Official announcement</span>
              </a> : heading}
            </li>;
          })}
        </ol>}
      </> : <p>No awards updates in this snapshot.</p>}
    </section>
    <section className={e.programme} aria-labelledby="programme-title">
      <h2 id="programme-title" className={e.sectionTitle}>Coming up</h2>
      <div>
        {upcoming.length ? <ol className={e.schedule} data-editorial-reveal>
          {upcoming.map(a => <li key={a.source}>
            <time className={e.programmeDate} dateTime={a.event_date!}>
              <span className="sr-only">{date(a.event_date!)}</span>
              <span aria-hidden="true">{programmeMonth.format(new Date(a.event_date!))}<strong>{a.event_date!.slice(8, 10)}</strong></span>
            </time>
            <div><h3>{a.source === "PGA" ? "Producers Guild nominations" : activityLabel(a.source)}</h3>
              {a.source_url && <a href={a.source_url}>Official schedule</a>}</div>
          </li>)}
        </ol> : <p>No verified upcoming dates in this snapshot.</p>}
        {!!unavailable.length && <div className={e.pending}><h3>Awaiting verified results</h3>
          {unavailable.map(a => <p key={a.source}>{a.source} · Checked {datetime(data.collected)}.
            {a.source_url && <> <a href={a.source_url}>Official source</a></>}</p>)}
        </div>}
      </div>
    </section>
    <details className={`${e.rankingsDisclosure} ${e.categoryIndex}`}>
      <summary>Explore Oscar categories</summary>
      <CategoryNav active="picture" />
      <p className={s.small}>Best Picture is the only forecast available in this preview.</p>
    </details>
  </div>;
}

function NominationForecast({ data, cutoff, filters }: {data: PreviewData; cutoff: number; filters: ForecastQuery}) {
  const season = data.season ?? Number(data.cutoff.slice(0, 4));
  const comparison = data.rankingChanges;
  const films = new Map(data.films.map(film => [film.id, film]));
  return <>
    <div className={e.spread}>
      <div className={e.lead}>
        <header className={e.titleBlock}>
          <h1><span>Awards</span>{" "}<em>Intelligence</em></h1>
          <p>The Best Picture Race<br />{season}–{String(season + 1).slice(-2)}</p>
        </header>
        <EditorialFeature key={data.recordId} stories={data.editorialStories ?? []} />
      </div>
      <section className={e.changesPanel} data-empty={!comparison?.items.length || undefined} id="ranking-changes" aria-labelledby="changes-title">
        <div className={e.rankingHeader}>
          <h2 id="changes-title">What’s changed</h2>
          {Boolean(comparison?.items.length) && comparison && <p className={e.comparison}>
            Developments from <time dateTime={comparison.date}>{shortUpdate(comparison.date).replace(/ ET$/, "")}</time> to{" "}
            <time dateTime={comparison.through}>{shortUpdate(comparison.through)}</time>
            {comparison.modelChanged && " · Model updated"}
            {comparison.populationChanged && " · Candidate pool updated"}
          </p>}
          <p className={e.comparison}>Forecast updated <time dateTime={data.generated}>{shortUpdate(data.generated)}</time></p>
        </div>
        {comparison?.items.length
          ? <ul className={`${s.ranking} ${e.changesList}`}>{comparison.items.map(change =>
            <li key={change.id}><Row film={change.filmId ? films.get(change.filmId) : undefined} change={change} /></li>)}</ul>
          : <p className={e.changesEmpty}>No significant developments available in the comparable forecasts.</p>}
      </section>
    </div>
    <NominationSections data={data} cutoff={cutoff} filters={filters} />
  </>;
}

const colors = ["#812a42", "#23556b", "#7d5918", "#395942", "#674280", "#943c20"];
const activityLabel = (source: string) => source === "Gotham nominee" ? "Gotham nominations"
  : source === "Gotham winner" ? "Gotham winners" : source === "AFI" ? "AFI selections" : `${source} nominations`;

function Chart({ films, snapshots, cutoff, slots = {}, milestones = [], onDate }: {
  films: Film[]; snapshots: Snapshot[]; cutoff: number; slots?: Record<string, number>;
  milestones?: Activity[]; onDate?: (id: string) => void;
}) {
  const [active, setActive] = useState("");
  const [range, setRange] = useState("30");
  const entries = films.flatMap((film, indexColor) => film.history.flatMap(([id, rank]) => {
    const index = snapshots.findIndex(x => x.id === id);
    return index < 0 ? [] : [{ film, color: slots[film.id] ?? indexColor, rank, index, id }];
  }));
  const high = range === "all" ? Math.max(cutoff, ...entries.map(e => e.rank)) : Number(range);
  const visible = entries.filter(e => e.rank <= high);
  const groups = new Map<string, typeof entries>();
  for (const entry of visible) {
    const key = `${entry.id}:${entry.rank}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  const times = snapshots.map(r => new Date(r.date).getTime());
  const start = times[0], end = times.at(-1) ?? start;
  const timeX = (value: number) => times.length < 2 || start === end ? 210 : 46 + 326 * (value - start) / (end - start);
  const x = (index: number) => timeX(times[index]);
  const y = (rank: number) => 35 + 149 * (rank - 1) / (high - 1);
  const markerTimes = new Map<number, string[]>();
  for (const event of milestones) {
    if (!event.event_date || event.status !== "COLLECTED") continue;
    const t = new Date(event.event_date + "T09:00:00-05:00").getTime();
    if (t >= start && t <= end) markerTimes.set(t, [...(markerTimes.get(t) ?? []), activityLabel(event.source)]);
  }
  const selected = entries.find(e => `${e.film.id}:${e.id}` === active);
  const overlaps = selected ? groups.get(`${selected.id}:${selected.rank}`) ?? [] : [];
  const selectedEvents = selected && selected.index > 0 ? selected.film.events.filter(event =>
    event.available && new Date(event.available) > new Date(snapshots[selected.index - 1].cutoff) &&
    new Date(event.available) <= new Date(snapshots[selected.index].cutoff)) : [];
  return <div>
    <div className={s.chips} aria-label="Rank range">{[["10","Top 10"],["30","Top 30"],["all","All Ranks"]].map(([value,label]) =>
      <button key={value} type="button" aria-pressed={range === value} onClick={() => {setRange(value); setActive("");}}>{label}</button>)}</div>
    <svg className={s.chart} viewBox="0 0 418 224" role="group" aria-label="Interactive ranking history. Rank one at the top.">
      <rect x="35" y="25" width="351" height={y(cutoff) - 25} fill="#f1e0df" />
      <line x1="35" x2="386" y1={y(cutoff)} y2={y(cutoff)} stroke="#9e6b7c" strokeDasharray="5 4" />
      <text x="43" y="17">Predicted nominees</text>
      {[...new Set(high <= 10 ? [1, 5, 10] : high <= 30 ? [1, 10, 20, high] : [1, Math.round(high / 3), Math.round(2 * high / 3), high])].map(rank =>
        <g key={rank}><line x1="35" x2="386" y1={y(rank)} y2={y(rank)} stroke="#ddcfc3" /><text x="30" textAnchor="end" y={y(rank) + 4}>#{rank}</text></g>)}
      {[...markerTimes].map(([t, labels]) => <g key={t}>
        <title>{labels.join(", ")}</title><line x1={timeX(t)} x2={timeX(t)} y1="28" y2="184" stroke="#876847" strokeDasharray="3 4" />
        <path d={`M${timeX(t)-4},28 l4,-4 l4,4 l-4,4 z`} fill="#876847" />
      </g>)}
      {snapshots.map((snapshot, i) => <g key={snapshot.id}>
        <line x1={x(i)} x2={x(i)} y1="25" y2="185" stroke="#cdbcb2" strokeDasharray={i > 0 && snapshots[i-1].model !== snapshot.model ? "4 3" : undefined} />
        {(i === 0 || i === snapshots.length - 1 || x(i + 1) - x(i) > 86) &&
          <text x={x(i)} y="209" textAnchor={i === 0 ? "start" : i === snapshots.length - 1 ? "end" : "middle"}>{date(snapshot.date).split(",")[0]}</text>}
      </g>)}
      {entries.map((e, i) => {
        const following = entries[i + 1];
        return following && following.film.id === e.film.id && following.index === e.index + 1 &&
          e.rank <= high && following.rank <= high && snapshots[following.index].model === snapshots[e.index].model
          ? <line key={`${e.film.id}:${e.id}:line`} x1={x(e.index)} x2={x(following.index)}
            y1={y(e.rank)} y2={y(following.rank)} stroke={colors[e.color]} strokeWidth="2" /> : null;
      })}
      {visible.map(e => <circle key={`${e.film.id}:${e.id}`} cx={x(e.index)} cy={y(e.rank)} r="7"
        tabIndex={0} role="button" aria-label={`${e.film.title}, rank ${e.rank}, ${date(snapshots[e.index].date)}`}
        fill={colors[e.color]} stroke="#fff" strokeWidth="2"
        onFocus={() => setActive(`${e.film.id}:${e.id}`)} onMouseEnter={() => setActive(`${e.film.id}:${e.id}`)} onClick={() => setActive(`${e.film.id}:${e.id}`)}
        onKeyDown={event => { if (event.key === "Enter" || event.key === " ") {event.preventDefault(); setActive(`${e.film.id}:${e.id}`);} }} />)}
    </svg>
    <p className={s.small} aria-live="polite">{selected ? `${overlaps.map(e => e.film.title).join(" / ") || selected.film.title} · Rank ${selected.rank} · ${datetime(snapshots[selected.index].date)}`
      : snapshots.length < 2 ? "Only one forecast has been recorded." : "Select a point to see its recorded rank. Gaps mark absent films or a model revision."}</p>
    {selectedEvents.length > 0 && <ul className={s.small}>{selectedEvents.map((event, i) =>
      <li key={i}>{event.date && date(event.date) + " · "}{event.body} — {resultLabels[event.kind] ?? "Recognition"}, {event.category}</li>)}</ul>}
    {selected && onDate && <button type="button" onClick={() => onDate(selected.id)}>Explore this forecast date</button>}
    {films.length > 0 && <ul className={s.legend}>{films.map((f, i) => <li key={f.id} style={{borderColor: colors[slots[f.id] ?? i]}}>{f.title}
      {entries.some(e => e.film.id === f.id && e.rank > high) && " · Some ranks outside view"}</li>)}</ul>}
  </div>;
}

function History({ data, cutoff, filters }: {data: PreviewData; cutoff: number; filters: ForecastQuery}) {
  const path = usePathname();
  const [ids, setIds] = useState(() => typeof filters.compare === "string"
    ? [...new Set(filters.compare.split(","))].filter(id => data.films.some(film => film.id === id)).slice(0, 6)
    : data.films.slice(0, 4).map(film => film.id));
  const [slots, setSlots] = useState<Record<string, number>>(() => Object.fromEntries(ids.map((id, i) => [id, i])));
  const [snapshotId, setSnapshotId] = useState(() => data.history.find(item => item.id === filters.snapshot)?.id
    ?? data.history.at(-1)?.id ?? "");
  const back = `${path}?${new URLSearchParams({ view: "history", compare: ids.join(","), snapshot: snapshotId })}#past-predictions`;
  const snapshot = data.history.find(item => item.id === snapshotId);
  const selected = ids.flatMap(id => data.films.find(f => id === f.id) ?? []);
  const options = data.films;
  return <section className={s.content}><p className={s.kicker}>Best Picture</p><h2>Season History</h2>
    <p>Compare contenders across recorded forecasts. Points from different models are shown separately.</p>
    <label className={s.search}>Add a contender<select value="" disabled={ids.length >= 6} onChange={e => {
      const id = e.target.value;
      if (!id) return;
      setSlots({...slots, [id]: colors.findIndex((_, index) => !ids.some(current => slots[current] === index))});
      setIds([...ids, id]);
    }}>
      <option value="">Choose a film (up to six)</option>{options.filter(f => !ids.includes(f.id)).map(f => <option value={f.id} key={f.id}>{f.title}</option>)}</select></label>
    <div className={s.chips}>{selected.map(f => <button key={f.id} type="button" style={{borderColor: colors[slots[f.id]]}} onClick={() => setIds(ids.filter(id => id !== f.id))}
      aria-label={`Remove ${f.title}`}>{f.title} ×</button>)}</div>
    {selected.length ? <Chart films={selected} snapshots={data.history} cutoff={cutoff} slots={slots} milestones={data.activities}
      onDate={id => {setSnapshotId(id); document.getElementById("past-predictions")?.scrollIntoView({block:"nearest"});}}/> : <p>Choose contenders to compare.</p>}
    <h3>Awards-season milestones</h3>
    <ul>{data.activities.filter(a => a.event_date).sort((a, b) => a.event_date!.localeCompare(b.event_date!)).map(a =>
      <li key={a.source}>{date(a.event_date!)} · {activityLabel(a.source)}{a.status === "ANNOUNCED_FUTURE" ? " (scheduled)" : a.status === "COLLECTED" ? " (verified)" : " (awaiting verification)"}</li>)}</ul>
    <h3>Selected films’ achievements</h3>
    {selected.map(f => <div key={f.id} className={s.filmEvents} style={{borderColor: colors[slots[f.id]]}}><strong>{f.title}</strong>
      {f.events.length ? <ul>{f.events.map((e,i) => <li key={i}>{e.date && date(e.date) + " · "}{e.body} · {resultLabels[e.kind] ?? e.kind}, {e.category} {e.source && <a href={e.source}>Source ↗</a>}</li>)}</ul>
        : <p className={s.small}>No verified achievements in the current registry.</p>}</div>)}
    <section id="past-predictions" className={s.railSection}><h3>Explore past predictions</h3>
    <p>See the predicted nominees from an earlier recorded forecast.</p>
    <label className={s.search}>Forecast date<select value={snapshotId} onChange={e => setSnapshotId(e.target.value)}>
      {data.history.map(r => <option value={r.id} key={r.id}>{datetime(r.date)}</option>)}</select></label>
    {snapshot && <><p className={s.small}>{datetime(snapshot.date)} · {snapshot.model !== data.model ? "This forecast used an earlier model." : "Current model."}</p>
      <ol className={s.historical}>{snapshot.top.slice(0, cutoff).map(f => <li key={f.id}>
        {data.films.some(row => row.id === f.id) ? <a href={filmUrl(path, f.id, back)} data-sr-film="awards">{f.title}</a> : f.title}</li>)}</ol></>}
    </section></section>;
}

function factor(feature: string, positive: boolean) {
  const prefix = { tiff: "TIFF programme", nyff: "NYFF programme", gotham: "Gotham Best Feature",
    afi: "AFI selection", golden: "Golden Globes film nominations", critics: "Critics Choice Best Picture", pga: "PGA theatrical feature" };
  const family = feature.split("__").at(-1) ?? "";
  const body = Object.entries(prefix).find(([name]) => family.startsWith(name))?.[1];
  if (body) {
    if (family.includes("OBSERVED_POSITIVE") || family.includes("OBSERVED_BEST_FEATURE_NOMINATION")) return `${body} recognition`;
    if (family.includes("CONFIRMED_NEGATIVE")) return `Outside the reviewed ${body} list`;
    if (family.includes("NOT_YET_ANNOUNCED")) return `${body} results still pending at cutoff`;
    return positive ? `${body} coverage available to the model` : `${body} recognition unavailable or unobserved`;
  }
  if (family.startsWith("runtime")) return "Runtime group";
  if (family.startsWith("genre")) return "Genre";
  if (family.startsWith("director")) return "Director’s past Academy recognition";
  if (family.startsWith("english")) return "Language";
  if (family.startsWith("us_")) return "Production country";
  return "Other film characteristics";
}

function Profile({ film, data, cutoff, embedded = false }: {
  film: Film; data: Pick<PreviewData, "history" | "previous">; cutoff: number; embedded?: boolean;
}) {
  const path = usePathname();
  const groups = film.events.reduce((map, event) => {
    map.set(event.body, [...(map.get(event.body) ?? []), event]); return map;
  }, new Map<string, Event[]>());
  const latest = data.history.at(-1);
  const changes = latest?.changes.flatMap(code => changeLabels[code] ?? []) ?? [];
  return <div className={s.content}>
    {!embedded && <Link href={path} className={s.back}>← Back to Forecast</Link>}
    {!embedded && <section className={s.profileLead} style={film.backdrop ? {"--still": `url("${image(film.backdrop, "w1280")}")`} as CSSProperties : undefined}>
      <Poster film={film} large /><div>
        <p className={s.kicker}>Best Picture · #{film.rank} <Movement rank={film.rank} previousRank={film.previousRank} newlyRanked={film.newlyRanked} /></p>
        <h2>{film.title}</h2>
        <p>{[film.directors.join(", "), film.year, film.runtime && `${film.runtime} min`].filter(Boolean).join(" · ")}</p>
        <p className={s.profileBadge}>{film.rank <= cutoff ? "Predicted nominee" : film.rank <= cutoff * 2 ? "On the bubble" : "Ranked contender"}
          {film.review && " · Eligibility under review"}</p>
        <p className={s.small}>{data.previous ? `Movement since ${date(data.previous)}` : "No earlier forecast with the current model to compare."}</p>
      </div>
    </section>}
    {embedded && <p className={s.profileBadge}>Best Picture · #{film.rank} <Movement rank={film.rank}
      previousRank={film.previousRank} newlyRanked={film.newlyRanked} />{film.review && " · Eligibility under review"}</p>}
    {!embedded && film.overview && <p className={s.overview}>{film.overview}</p>}
    <section className={s.railSection}><h3>Ranking history</h3><Chart cutoff={cutoff} films={[film]} snapshots={data.history} />
      {film.events.length > 0 && <p className={s.small}>Recent recognition · {film.events.slice(0, 3).map(e =>
        `${e.date ? date(e.date) + " · " : ""}${e.body} ${resultLabels[e.kind]?.toLowerCase() ?? "recognition"}`).join("  /  ")}</p>}
    </section>
    {!embedded && <section className={s.railSection}><h3>Awards &amp; nominations</h3>
      <p className={s.small}>Selected recognition from the available registry. Category and recipient coverage vary by source.</p>
      {groups.size ? [...groups].map(([body, events]) => <div className={s.awardGroup} key={body}><h4>{body}</h4>
        <ul>{events.map((event, i) => <li key={i}>
          <strong className={event.kind === "winner" || event.kind === "prize" ? s.won : s.result}>{resultLabels[event.kind] ?? event.kind}</strong>
          <span>{event.category}{!!event.recipients?.length && ` · ${event.recipients.join(", ")}`}{event.participants?.map(person => ` · ${person.name} (${person.role})`)}{event.date && <small> · {date(event.date)}</small>}</span>
          <small>{event.used ? "Forecast input" : "Supplementary"}</small>
          {event.source && <a href={event.source}>Source <span aria-hidden="true">↗</span></a>}
        </li>)}</ul></div>) : <p>No verified recognition is attached to this film yet.</p>}
    </section>}
    <section className={s.railSection}><h3>What changed</h3>
      {film.changes.new_evidence?.map((event, i) => <p key={i}>New recognition · {event.body} — {event.category}</p>)}
      {!!film.changes.source_corrections?.length && <p>Some source evidence for this film was corrected or added.</p>}
      {film.admissionChanged && <p>{film.review ? "This film moved into eligibility review." : "This film moved out of eligibility review."}</p>}
      {changes.length > 0 && <p className={s.small}>Across the forecast · {changes.join(" · ")}.</p>}
      {film.effects.before_rank !== undefined && film.effects.after_rank !== undefined &&
        <details><summary>Evidence-only comparison</summary><p>Holding the current model and common candidate list fixed,
          the evidence-only run placed this film at #{film.effects.after_rank}, compared with #{film.effects.before_rank} before the update.</p></details>}
      {!data.previous && <p>The earlier forecast used a different model. Its rank is shown in history with a separate point.</p>}
    </section>
    <section className={s.railSection}><h3>Why it&apos;s ranked here</h3>
      <p>These factors helped shape the current ranking. Their effect depends on the other information available.</p>
      {(["top_positive_drivers", "top_negative_drivers"]).map((key, i) => <div key={key}><h4>{i ? "Factors weighing against it" : "Factors supporting it"}</h4>
        <ul>{[...new Set((film.drivers[key] ?? []).map(f => factor(f, !i)))].map(f => <li key={f}>{f}</li>)}</ul></div>)}
    </section>
  </div>;
}

export function EmbeddedFilmForecast({ film, history, previous }: {
  film: Film; history: PreviewData["history"]; previous: PreviewData["previous"];
}) {
  return <div className={s.shell}><Profile film={film} data={{ history, previous }} cutoff={pictureNominationSlots} embedded /></div>;
}

function Method({data}: {data: PreviewData}) {
  return <section className={s.content}><p className={s.kicker}>About the forecast</p><h2>How it works</h2>
    <p>These rankings estimate which films the Academy may nominate for Best Picture. The forecast uses film information,
      directors’ past Academy recognition, selected festival programmes and verified awards evidence available at the stated cutoff.</p>
    <p>It displays ranks. The underlying scores are uncalibrated, so a rank does not express a probability.
      Film eligibility and source coverage may be incomplete. The Academy determines eligibility and announces the official nominees.</p>
    <p>Rankings can change as evidence arrives or candidates qualify.
      Current-season performance will be assessed when the Academy announces the nominees.</p>
    {!data.fixture && <><h3>How often did it find the nominees?</h3>
    <div className={s.metrics}>{[["12-01", "December 1"], ["12-15", "December 15"], ["01-15", "January 15"]].map(([key, label]) =>
      <div key={key}><strong>{data.metrics[key]}%</strong><span>{label}</span></div>)}</div>
    <p>These are average shares of actual nominees found in the top ten in historical tests.
      Those tests used Academy entry lists. Accuracy across the broader field of live contenders remains unverified.</p></>}
    <details className={s.disclosure}><summary>Model and evidence details</summary>
      <p>Frozen model {data.model} uses regularized logistic regression. Scores are uncalibrated. The preview displays ranks.</p>
      <p>There are {data.films.length.toLocaleString("en-US")} ranked candidates. Evidence cutoff {datetime(data.cutoff)}.
        Historical evaluations train on earlier seasons and test on a later season.</p>
      <ul>{data.activities.map(a => <li key={a.source}>{a.source} · {a.status.toLowerCase().replaceAll("_", " ")}
        {a.access?.includes("403") && " · Reviewed official release; direct access blocked"}</li>)}</ul>
    </details>
  </section>;
}

export function Preview({ data, query }: {data: PreviewData; query: ForecastQuery}) {
  const path = usePathname();
  const category = categories.find(c => c.id === query.category) ?? categories[0];
  const film = query.film ? data.films.find(f => f.id === query.film) : undefined;
  const view = film ? "film" : query.view ?? "forecast";
  const front = view === "forecast" && !query.film && category.available && data.stage === "pre_nomination";
  const navigation = <nav className={e.sectionNav} aria-label="Awards Intelligence">
      {[["forecast", "Forecast"], ["history", "Season History"], ["method", "How it works"]].map(([id, label]) =>
        <Link key={id} href={id === "forecast" ? path : `${path}?view=${id}`}
          prefetch={false} aria-current={(view === id || view === "film" && id === "forecast") ? "page" : undefined}>{label}</Link>)}
    </nav>;
  return <ScreeningRoomFrame navigation={navigation}><div className={`${editorialSerif.variable} ${s.shell} ${front ? e.front : ""}`}
    data-editorial={front ? "" : undefined}>
    {data.fixture && <p className={s.disclosure}>Demo fixture · All films, awards and rankings are synthetic.</p>}
    {!front && <header className={s.masthead}><p className={s.kicker}>2026 season · Experimental forecast</p><h1>Awards Intelligence</h1></header>}
    {view === "forecast" && !front && <CategoryNav active={category.id} />}
    {film ? <Profile film={film} data={data} cutoff={category.cutoff} /> : view === "history" ? <History data={data} cutoff={categories[0].cutoff} filters={query}/> :
      view === "method" ? <Method data={data}/> : query.film ? <p>That film is unavailable in this forecast.</p> :
      front ? <NominationForecast data={data} cutoff={category.cutoff} filters={query}/> :
      category.available ? <section className={s.content}><h2>{category.label}</h2><p>This awards-season stage is unavailable in the preview.</p></section> :
      <section className={s.content}><h2>{category.label}</h2><p>Nomination predictions for this category are not available in this preview.</p></section>}
    <footer className={`${s.footer} ${front ? e.editionFooter : ""}`}>Experimental nomination forecast · Evidence through {datetime(data.cutoff)}
      {data.lastSuccessfulCheck && <> · Last successful source check {datetime(data.lastSuccessfulCheck)}</>}.</footer>
  </div></ScreeningRoomFrame>;
}
