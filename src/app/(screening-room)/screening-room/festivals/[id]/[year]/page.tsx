import { Newsreader } from "next/font/google";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { circuitManifest, loadCircuit, loadEditionProgramme } from "../../../../festival-circuit-data";
import { filmHref, first, loadCatalog, loadWork, tmdbArt, type Query } from "../../../../catalog";
import { isLimitedFestival, isPrivateFestivalPreview, limitedFestivalShell, loadFestivalEvidence } from "../../../../festival-evidence-data";
import { filterFestivalProgramme } from "../../../../festival-evidence.mjs";
import { festivalHighlightReason, orderFestivalHighlights, recognitionLabels } from "../../../../festival-highlights.mjs";
import { ScreeningRoomBreadcrumb, ScreeningRoomFrame } from "../../../../screening-room-frame";
import { circuitStatus, officialProgrammeStatus, circuitToday, festivalEditionHref, formatEditionDates, programmeIsPublic, wallFilms } from "../../../../../../../public/awards-intelligence/festival-circuit-policy.mjs";
import { filmWithOrigin, startFrame } from "../../../../../../../public/awards-intelligence/festival-film-wall.mjs";
import { filmReturn, safeFilmOrigin } from "../../../../../../../public/awards-intelligence/screening-room-context.mjs";
import { EditionWall, type Film } from "./edition-wall";
import "../../../../../../../public/awards-intelligence/festival-circuit.css";
import "./edition.css";

const editorial = Newsreader({
  subsets: ["latin"], weight: ["400", "600"], style: ["normal", "italic"], variable: "--edition-serif",
});
const reviewDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const agendaMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
type Props = { params: Promise<{ id: string; year: string }>; searchParams: Promise<Query> };
type Citation = { url: string; publisher: string };
type Recognition = { id: string; category: string; kind: string; result: string; recipient?: string; title?: string; workId?: string; source: Citation };
type Screening = { id: string; date: string; time?: string; venue: string; access?: string; source: Citation };
type ProgrammeRow = {
  key: string; title: string; href?: string; format?: string; sections: string[]; aliases?: string[]; directors?: string[];
  memberships?: { section: string; premiere?: string; source: Citation }[];
  screenings?: Screening[]; recognition?: Recognition[];
  access?: { id: string; label: string; source: Citation }[];
};

export async function generateMetadata({ params }: Props) {
  const { id, year } = await params;
  const festival = circuitManifest.festivals.find(item => item.id === id);
  return { title: festival ? `${festival.fullName} ${year} · The Screening Room` : "Festival Circuit" };
}

export default async function FestivalEdition({ params, searchParams }: Props) {
  const [route, query, requestHeaders] = await Promise.all([params, searchParams, headers()]);
  const { id, year } = route;
  const host = requestHeaders.get("host");
  const preview = isPrivateFestivalPreview(host);
  const restricted = !preview && isLimitedFestival(id);
  const { festivals, replays, policy } = await loadCircuit(preview);
  const festival = festivals.find(item => item.id === id);
  const edition = festival?.editions.find(item => item.year === year);
  if (!festival || !edition) notFound();

  const replay = first(query.circuitReplay);
  const replayDate = Object.entries(replays).find(([key]) => key === replay)?.[1];
  const today = replayDate || circuitToday();
  const legacyFilms: Film[] = wallFilms(edition, today, policy);
  const key = `${id}:${year}`;
  const shell = restricted ? limitedFestivalShell(key) : undefined;
  const evidence = await loadFestivalEvidence(key, today, host);
  const limited = restricted && !evidence;
  const state = shell?.state ?? evidence?.state ?? (restricted ? "unknown" : undefined);
  const published = state ? state === "partial" || state === "announced" : programmeIsPublic(edition, today);
  // The catalogue includes records added later than the historical preview date.
  const legacyProgramme = !restricted && !evidence && published && !replayDate ? await loadEditionProgramme(`${id}:${year}`) : [];
  const awards = legacyFilms.filter(film => film.festivalPrize);
  const results = edition.results && today >= edition.results.date ? edition.results : undefined;
  const officialProgramme = shell?.programme ?? evidence?.programmeURL ??
    (edition.lineup && today >= edition.lineup.date ? edition.lineup.source : edition.source);
  const candidate = safeFilmOrigin(first(query.back));
  const origin = candidate.startsWith("/screening-room?") && candidate.endsWith("#festival-circuit") ? candidate : "";
  const fallback = `/screening-room?${new URLSearchParams({ circuit: id, ...(replayDate ? { circuitReplay: replay } : {}) })}#festival-circuit`;
  const editionQuery = new URLSearchParams({
    ...(origin ? { back: origin } : {}),
    ...(replayDate ? { circuitReplay: replay } : {}),
  });
  const editionSuffix = editionQuery.size ? `?${editionQuery}` : "";
  const path = festivalEditionHref(id, year) + editionSuffix;
  const workRoutes = evidence ? (await loadCatalog()).byId : undefined;
  const reviewedProgrammeById = new Map((evidence?.programme ?? []).filter(row => row.workId).map(row => [row.workId, row]));
  const highlightIds = new Set([...reviewedProgrammeById.keys(),
    ...(evidence?.recognition ?? []).map(({ workId }) => workId).filter(Boolean),
    ...(evidence?.distinctions ?? []).map(({ workId }) => workId).filter(Boolean)]);
  const candidates = evidence ? await Promise.all([...highlightIds].flatMap(id => {
    const row = reviewedProgrammeById.get(id);
    const entry = workRoutes?.get(id);
    if (!entry) return [];
    const reason = festivalHighlightReason(evidence, id, today, {
      start: edition.start, end: edition.end, noncompetitive: festival.id === "nyff",
    });
    if (!reason) return [];
    return [loadWork(id, null).then(work => {
      const still = evidence.visibility === "private"
        ? tmdbArt(entry.backdrop || work?.profile?.film_identity.backdrop, "w780")
        : evidence.artwork[id]?.artwork;
      return still ? {
        title: row?.title ?? entry.title,
        director: row?.directors.join(", ") || work?.profile?.talent?.director || "",
        section: row?.sections.join(" · ") ?? "",
        recognition: reason.label, reasonKind: reason.kind ?? reason.type, still, href: filmHref(id),
      } : null;
    })];
  })) : [];
  const reviewedFilms = candidates.filter((item): item is NonNullable<typeof item> => item !== null);
  const films: Film[] = reviewedFilms.length
    ? orderFestivalHighlights(reviewedFilms, legacyFilms.map(item => item.href)).slice(0, policy.wallLimit) : legacyFilms;
  const reviewedProgramme: ProgrammeRow[] = (evidence?.programme ?? []).map(row => ({
    ...row,
    href: row.workId && workRoutes?.has(row.workId) ? filmHref(row.workId) : undefined,
  }));
  const listProgramme: ProgrammeRow[] = evidence ? reviewedProgramme :
    legacyProgramme.length ? legacyProgramme.map(row => ({ ...row, key: row.href })) :
      replayDate ? films.map(film => ({ ...film, key: film.href, sections: [film.section] })) : [];
  const sections = [...new Set(listProgramme.flatMap(row => row.sections))].sort();
  const requestedSection = first(query.section);
  const section = sections.includes(requestedSection) ? requestedSection : "";
  const term = first(query.q).trim().slice(0, 120);
  const searchParamsForReturn = new URLSearchParams(editionQuery);
  if (section) searchParamsForReturn.set("section", section);
  if (term) searchParamsForReturn.set("q", term);
  const back = festivalEditionHref(id, year) +
    (searchParamsForReturn.size ? `?${searchParamsForReturn}` : "") + "#programme";
  const filtered: ProgrammeRow[] = filterFestivalProgramme(listProgramme, section, term);
  const status = circuitStatus(edition, today);
  const announcement = officialProgrammeStatus(edition, today);
  const displayStatus = replayDate ? `${status} · As of ${reviewDate.format(new Date(today))}` : status;
  const website = "website" in edition ? edition.website : edition.source;
  const milestones: { id: string; date: string; time?: string; label: string; source: { url: string } }[] =
    (shell?.milestones ?? evidence?.milestones ?? []).filter(item => item.date >= today);
  const recognition: Recognition[] = evidence?.recognition ?? [];
  const coverage: { id: string; key: string; scope: string; expected?: number; recorded?: number }[] =
    (evidence?.coverage ?? []).filter(fact => fact.key !== "edition" && Number.isInteger(fact.expected));

  return <ScreeningRoomFrame active="discover" navigation={null}>
    <article id="festival-edition" className={`circuit edition-page ${editorial.variable}`} data-accent={festival.accent}
      data-edition-visibility={preview ? "private" : limited ? "limited" : "enriched"}>
      <ScreeningRoomBreadcrumb parent={{ label: "Festival Circuit", href: origin ? filmReturn(origin) : fallback }} current={year} />
      <header className="edition-header">
        <div className="edition-masthead">
          <p className="edition-place">{edition.place}</p>
          <h1>{festival.fullName}</h1>
          <div className="edition-header-meta">
            <div className="edition-calendar">
              <p className="edition-dates">{formatEditionDates(edition)}</p>
              {festival.editions.length > 1 && <nav className="edition-years" aria-label="Festival editions">
                <span>Editions</span>
                {[...festival.editions].sort((a, b) => b.year.localeCompare(a.year)).map(item => (
                  item.year === year
                    ? <span key={item.year} aria-current="page">{item.year}</span>
                    : <a key={item.year} href={festivalEditionHref(id, item.year) + editionSuffix}>{item.year}</a>
                ))}
              </nav>}
            </div>
            <div className="edition-header-actions">
              <p>{displayStatus} · {announcement}</p>
              <a className="circuit-action" href={website}>Official festival website</a>
              {officialProgramme !== website && <a className="circuit-action" href={officialProgramme}>Official programme</a>}
              {shell?.tickets && <a className="circuit-action" href={shell.tickets}>Official tickets</a>}
            </div>
          </div>
        </div>
        {milestones.length > 0 && <section className="edition-agenda" aria-labelledby="edition-agenda-title">
          <h2 id="edition-agenda-title" className="edition-agenda-title">Coming up</h2>
          <ul role="list">{milestones.map(item => {
            const date = new Date(item.date);
            const description = item.time ? `${item.label} · ${item.time}` : item.label;
            return <li key={item.id}>
              <a href={item.source.url} aria-label={`${reviewDate.format(date)}. ${description}`}>
                <time dateTime={item.date}>
                  <span className="edition-agenda-day">{date.getUTCDate()}</span>{" "}
                  <span className="edition-agenda-month">{agendaMonth.format(date)}</span>
                </time>
                <span className="edition-agenda-event">{description}</span>
              </a>
            </li>;
          })}</ul>
        </section>}
      </header>

      {films.length > 0 && <EditionWall films={films} initial={startFrame(first(query.circuitFilm), films)} path={path} />}

      {limited && <p className="edition-note">Programme listings are not available on Screening Room for this edition. {shell?.note ?? "Visit the official festival website for the latest information."}</p>}

      {!limited && (evidence?.visibility !== "enriched" ? (published || evidence) : listProgramme.length > 0) && <section id="programme" className="edition-section" aria-labelledby="edition-programme-title">
        <header className="circuit-programme-header">
          <h2 id="edition-programme-title">{replayDate ? "Programme highlights" : "Programme"}</h2>
        </header>
        {evidence ? <p className="edition-note">{preview && "Private review · "}{listProgramme.length} recorded works.
          {state === "partial" && " Coverage varies by section."}
          {listProgramme.some(row => !row.href) && " Some works are awaiting a profile match."}
        </p> : <p className="edition-note">{replayDate ? "Dated selection from the archive." :
          `${listProgramme.length} films with Screening Room profiles. Festival coverage may be incomplete.`}</p>}
        {coverage.length > 0 && <p className="edition-note">
          {coverage.map(item => `${item.recorded ?? "—"} of ${item.expected} ${item.scope}`).join(" · ")}
        </p>}
        {listProgramme.length > 0 ? <>
          <form action={festivalEditionHref(id, year) + "#programme"} className="edition-filters" aria-label="Filter festival programme">
            {[...editionQuery].map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
            <label>Find a film<input name="q" type="search" defaultValue={term} maxLength={120} /></label>
            <label>Programme section<select name="section" defaultValue={section}>
              <option value="">All sections</option>
              {sections.map(item => <option key={item}>{item}</option>)}
            </select></label>
            <button type="submit" className="circuit-action">Apply filters</button>
            {(term || section) && <a className="circuit-action" href={path + "#programme"}>Clear filters</a>}
          </form>
          {filtered.length < listProgramme.length && <p className="edition-note">{filtered.length} of {listProgramme.length} works</p>}
          {filtered.length ? <ul className="edition-programme-list">{filtered.map(film => <ProgrammeItem key={film.key} film={film} back={back} />)}</ul>
            : <p className="edition-note">No works match these filters.</p>}
        </> : <p className="edition-note">{published ? "No reviewed programme entries are available here yet." :
          "Check the festival source for programme updates."}</p>}
      </section>}

      {(results || recognition.length > 0) && <section className="edition-section edition-results" id="festival-recognition" aria-labelledby="edition-recognition-title">
        <header className="circuit-programme-header">
          <h2 id="edition-recognition-title">Festival recognition</h2>
          {results && <a className="circuit-action" href={results.source}>Official results</a>}
        </header>
        {recognition.length > 0 ? <ul className="edition-programme-list">{recognition.map(item => <li key={item.id}>
          <div className="edition-programme-entry">
            {item.workId && workRoutes?.has(item.workId)
              ? <a data-sr-film className="edition-recognition-film" href={filmWithOrigin(filmHref(item.workId), path + "#festival-recognition")}>
                <strong>{item.title || item.recipient || item.category}</strong>
              </a>
              : <strong>{item.title || item.recipient || item.category}</strong>}
            <span>{recognitionLabels[item.kind] ?? item.kind} · {item.category} · {item.result}</span>
            <a className="edition-citation" href={item.source.url}>{item.source.publisher}</a>
          </div>
        </li>)}</ul> : awards.length > 0 && <ul className="edition-programme-list">{awards.map(film => <li key={film.href}>
          <a href={filmWithOrigin(film.href, path + "#festival-recognition")} data-sr-film>
            <strong>{film.title}</strong><span>{film.festivalPrize}</span>
          </a>
        </li>)}</ul>}
      </section>}
    </article>
  </ScreeningRoomFrame>;
}

const programmeFormats: Record<string, string> = {
  episodic: "Episodic", short: "Short", installation: "Installation", performance: "Performance", revival: "Revival",
};

function ProgrammeItem({ film, back }: { film: ProgrammeRow; back: string }) {
  const title = <>
    <strong>{film.title}</strong>
    {film.directors?.length ? <span>{film.directors.join(", ")}</span> : null}
    {film.sections.length > 0 && <span>{[...film.sections, programmeFormats[film.format ?? ""]].filter(Boolean).join(" · ")}</span>}
  </>;
  return <li>
    {film.href ? <a className="edition-programme-entry" href={filmWithOrigin(film.href, back)} data-sr-film>{title}</a> :
      <div className="edition-programme-entry">{title}</div>}
    {film.memberships?.map((entry, i) => entry.premiere &&
      <p className="edition-note" key={i}>{entry.premiere} · <a className="edition-citation" href={entry.source.url}>{entry.source.publisher}</a></p>)}
    {film.screenings?.map(item => <p className="edition-note" key={item.id}>
      <time dateTime={item.date}>{reviewDate.format(new Date(item.date))}</time>
      {item.time && ` · ${item.time}`} · <a className="edition-citation" href={item.source.url}>{item.venue}</a>{item.access && ` · ${item.access}`}
    </p>)}
    {film.access?.map(item => <p className="edition-note" key={item.id}>
      <a className="edition-citation" href={item.source.url}>{item.label}</a>
    </p>)}
    {film.recognition?.map(item => <p className="edition-note" key={item.id}>
      {recognitionLabels[item.kind] ?? item.kind} · <a className="edition-citation" href={item.source.url}>{item.category}</a> · {item.result}
    </p>)}
  </li>;
}
