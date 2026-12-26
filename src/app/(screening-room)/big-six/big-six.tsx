"use client";

import { Newsreader } from "next/font/google";
import { useState } from "react";
import { ScreeningRoomFrame } from "../screening-room-frame";
import { categories, categoryOrder, checkpoints, type Category, type Checkpoint, type Nominee,
  type Race, type Review, type Snapshot } from "./contract";
import s from "./big-six.module.css";

import { EditorialFeature } from "../awards-preview/editorial-feature";
import type { EditorialStory } from "../awards-preview/editorial-data";
import editorialStyles from "../awards-preview/editorial.module.css";
import { calendar, dayLabel, developments, editorialDesk, observations, titleOf,
  type FilmCard, type Milestone, type RankObservation } from "./presentation";
import { RaceEvolution } from "./race-evolution";
import { nominationResultsHref, predictionLabel, projectNominationResults } from "./nomination-results";

const categoryCheckpoints = [["nomination_day", "Nomination Day"], ["final_voting_close", "Voting Close"]] as const;

const editorialFont = Newsreader({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--big-six-serif" });

function Art({ src, className }: { src?: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  // Reviewed TMDb derivatives are already sized for this surface.
  // eslint-disable-next-line @next/next/no-img-element
  return src && !failed ? <img className={className} src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : null;
}

function Artwork({ nominee }: { nominee: Nominee }) {
  const sources = nominee.portraits.length ? nominee.portraits : [nominee.art.poster || nominee.art.backdrop].filter(Boolean);
  return <span className={s.artwork} data-pair={sources.length > 1} aria-hidden="true">
    <span>{titleOf(nominee).split(" ").slice(0, 2).map(word => word[0]).join("")}</span>
    {sources.map(src => <Art key={src} src={src} />)}
  </span>;
}

function sorted(race: Race, snapshot?: Snapshot) {
  return [...race.nominees].sort((a, b) => (snapshot ? snapshot.ranks[a.id] - snapshot.ranks[b.id] : 0)
    || titleOf(a).localeCompare(titleOf(b), "en"));
}

function Recognition({ nominee, until, demonstration }: { nominee: Nominee; until: number; demonstration: boolean }) {
  const items = nominee.recognition.filter(r => Date.parse(r.at) <= until && r.source)
    .sort((a, b) => Number(b.stage === "winner") - Number(a.stage === "winner") || Date.parse(b.at) - Date.parse(a.at))
    .filter((r, i, rows) => rows.findIndex(item => item.body === r.body) === i).slice(0, 3);
  if (!items.length) return null;
  return <ul className={s.recognition}>{items.map(item => <li key={item.body} data-win={item.stage === "winner"}>
    {demonstration ? <span>{item.body} {item.stage === "winner" ? "win" : "nomination"}</span>
      : <a href={item.source!}>{item.body} {item.stage === "winner" ? "win" : "nomination"}</a>}
  </li>)}</ul>;
}

function RaceCalendar({ events, at, demonstration }: { events: Milestone[]; at: number; demonstration: boolean }) {
  const completed = events.filter(event => Date.parse(event.at) <= at);
  const upcoming = events.filter(event => Date.parse(event.at) > at);
  return <section className={s.raceCalendar} aria-label="Awards calendar"><h4>Awards calendar</h4>
    {([["Completed", completed.slice(-5)], ["Upcoming", upcoming]] as const).map(([label, list]) => !!list.length &&
      <div key={label}><p className={s.eyebrow}>{label}</p><ul>{list.map(event =>
        <li key={event.at + event.label}><time dateTime={event.at}>{dayLabel(event.at)}</time>
          {event.source && !demonstration ? <a href={event.source}>{event.label}</a> : <span>{event.label}</span>}</li>)}</ul></div>)}
  </section>;
}

function HowWeDid({ evaluation, slate, cards, forecastHref, demonstration }: {
  evaluation: NonNullable<Review["evaluation"]>; slate: Nominee[]; cards: FilmCard[];
  forecastHref?: string; demonstration: boolean;
}) {
  const results = projectNominationResults(slate, evaluation, cards);
  return <section id="nomination-results" className={s.section} aria-labelledby="results-title">
    <div className={s.sectionHead}>
      <div><p className={s.eyebrow}>Best Picture · {demonstration ? "Simulated nomination evaluation" : "Nomination forecast evaluation"}</p>
        <h2 id="results-title">How We Did</h2></div>
      {forecastHref && <a className={s.archiveLink} href={forecastHref}>View the preserved nomination forecast <span aria-hidden="true">↗</span></a>}
    </div>
    <div className={s.evaluationLead}>
      <p className={s.score}><strong>{results.correctCount}<span>/{results.nominees.length}</span></strong> nominees correctly predicted</p>
      <ul className={s.posterStrip} aria-label={demonstration ? "Demonstration Best Picture nominee slate" : "Verified Best Picture nominee slate"}>
        {results.nominees.map(film => {
          const copy = <>
            <span className={s.evalArt}>
              <Art key={film.poster} src={film.poster} />
              {!film.correct && <span className={s.unexpectedStrip}>Unexpected nominee</span>}
            </span>
            <strong>{film.title}</strong>
            {film.correct && <small className={s.correctStatus}><span aria-hidden="true">✓ </span>Correctly predicted</small>}
            <small>{predictionLabel(film.rank)}</small>
          </>;
          return <li key={film.id} data-outcome={film.correct ? "correct" : "unexpected"}>
            {film.profile ? <a href={film.profile}>{copy}</a> : <span className={s.evalFilm}>{copy}</span>}
          </li>;
        })}
      </ul>
    </div>
    {!!results.missed.length && <section className={s.outcomes} aria-labelledby="misses-title">
      <h3 id="misses-title">Predicted but not nominated</h3>
      <ul>{results.missed.map(film => {
        const copy = <><span className={s.evalArt} aria-hidden="true"><Art key={film.poster} src={film.poster} /></span>
          <span><strong>{film.title}</strong><small className={s.missedStatus}>Not nominated</small>
            <small>{predictionLabel(film.rank)}</small></span></>;
        return <li key={film.title}>{film.profile ? <a href={film.profile}>{copy}</a> : <span className={s.evalFilm}>{copy}</span>}</li>;
      })}</ul>
    </section>}
    {demonstration && <details className={s.dataAlternative}><summary>Simulated pre-nomination forecast</summary>
      <ol>{evaluation.forecast.map(title => <li key={title}>{title}</li>)}</ol></details>}
  </section>;
}

export function BigSix({ data, requestedCategory, requestedCheckpoint, closeReached = true, asOf, archiveHref, evaluationCards = [],
  openingStories = [], demonstration, demoHistory = {} }: {
  data: Review; requestedCategory?: string; requestedCheckpoint?: string; closeReached?: boolean; asOf?: number;
  archiveHref?: string; evaluationCards?: FilmCard[]; openingStories?: EditorialStory[];
  demonstration?: boolean; demoHistory?: Partial<Record<Category, RankObservation[]>>;
}) {
  const [active, setActive] = useState<Category>(() => categoryOrder.find(id => id === requestedCategory) ?? "best_picture");
  const [checkpoint, setCheckpoint] = useState<Checkpoint>(closeReached &&
    (requestedCheckpoint === "final_voting_close" || ((data.edition === "official" || demonstration) && !requestedCheckpoint))
    ? "final_voting_close" : "nomination_day");
  const race = data.categories.find(item => item.id === active)!;
  const snapshot = race.snapshots.find(item => item.checkpoint === checkpoint);
  const end = data.milestones.find(m => m.checkpoint === checkpoint)!;
  const current = closeReached ? "final_voting_close" : "nomination_day";
  const happenedBy = asOf ?? Date.parse(data.milestones.find(item => item.checkpoint === current)!.at);
  const raceDate = checkpoint === current ? happenedBy : Date.parse(end.at);
  const evaluationHref = nominationResultsHref(requestedCheckpoint,
    demonstration && !closeReached ? "nomination" : undefined);
  const editorial = editorialDesk(data, happenedBy, !!demonstration, openingStories, evaluationHref);
  const eventList = calendar(race, data);
  const history = (demonstration && demoHistory[active] || observations(race))
    .filter(item => Date.parse(item.at) <= Date.parse(end.at));
  const latest = developments(race, raceDate).slice(0, 3);
  const hasRankings = data.categories.some(item => item.snapshots.some(snap => snap.checkpoint === checkpoint));
  const ties = snapshot ? Object.values(snapshot.ranks) : [];
  return <ScreeningRoomFrame navigation={<nav className={s.nav} aria-label="Awards Intelligence">
    <a href="#big-six">Big Six</a><a href="#race-detail">Race detail</a>
    {data.evaluation && <a href={active === "best_picture" ? "#nomination-results"
      : nominationResultsHref(checkpoint, demonstration && !closeReached ? "nomination" : undefined)}>How We Did</a>}
  </nav>}>
    <div className={`${editorialFont.variable} ${s.page}`}>
      {demonstration && <div className={s.preview} role="note"><span>Private Big Six Preview · Synthetic nominations, rankings and outcomes</span>
        {archiveHref && <a href={archiveHref}>Preserved production nomination forecast</a>}</div>}
      {!demonstration && data.edition !== "official" && <div className={s.preview}>
        <span>{data.edition === "synthetic" ? "Synthetic nomination-day rehearsal" : `${data.season} Oscars · Historical replay`}</span>
        <div><a href="?bigSix=pre">Before nominations</a><a href="?bigSix=historical">Historical field</a><a href="?bigSix=synthetic">Rehearsal</a></div>
      </div>}
      <div className={`${s.spread} ${editorialStyles.front}`}>
        <header className={`${editorialStyles.titleBlock} ${s.mast}`}>
          <h1><span>Awards</span>{" "}<em>Intelligence</em></h1><p>The {data.season} Oscar Race</p>
        </header>
        <div className={`${s.feature} ${editorialStyles.front}`}><EditorialFeature stories={editorial.stories} /></div>
        <section className={s.changes} aria-labelledby="changes-title">
          <h2 id="changes-title">What’s Changed</h2>
          {editorial.changes.length ? <ul className={s.dispatch}>{editorial.changes.map(story =>
            <li key={story.id}><a href={story.href}>
              <span className={s.dispatchArt}><Art key={story.artwork?.url} src={story.artwork?.url} /></span>
              <span><small>{categories[story.category]} · <time dateTime={story.at}>{dayLabel(story.at)}</time></small>
                <strong>{story.headline}</strong><span>{story.description}</span></span>
            </a></li>)}</ul> : data.academy && <a href={data.academy}>Academy nomination announcement</a>}
        </section>
      </div>
      <section className={s.section} id="big-six" aria-labelledby="categories-title">
        <div className={s.sectionHead}><h2 id="categories-title">The Big Six</h2>
          {closeReached ? <div className={s.switch} role="group" aria-label="Forecast checkpoint">
            {categoryCheckpoints.map(([key, label]) =>
              <button type="button" key={key} aria-pressed={checkpoint === key} onClick={() => setCheckpoint(key)}>
                {label}
              </button>)}</div> : <p className={s.asOf}>Nomination Day</p>}
        </div>
        <div className={s.grid} role="group" aria-label="Choose an award category">
          {categoryOrder.map(id => {
            const item = data.categories.find(c => c.id === id)!;
            const ranks = item.snapshots.find(snap => snap.checkpoint === checkpoint);
            const leaders = ranks ? sorted(item, ranks).filter(n => ranks.ranks[n.id] === 1) : [];
            return <button type="button" className={s.card} key={id} data-category={id}
              aria-pressed={id === active} aria-controls="race-detail" onClick={() => {
                setActive(id);
                const url = new URL(window.location.href);
                url.searchParams.set("category", id);
                window.history.replaceState(window.history.state, "", url);
              }}>
              <span className={s.cardTitle}>{categories[id]}</span>
              {leaders.length ? <span className={s.leaders} data-tied={leaders.length > 1}>
                {leaders.map(n => <span className={s.leader} key={n.id}>
                  <strong>{n.person || n.title}</strong>
                  {n.person && <em>{n.title}</em>}
                </span>)}
                {leaders.length > 1 && <span className={s.tieLabel}>Tied for first</span>}
              </span> : <span className={s.cardStatus}>{demonstration ? "Demo nominees" : "Confirmed nominees"}</span>}
            </button>;
          })}
        </div>
        {hasRankings && <p className={s.disclosure}>{demonstration ? "Demonstration rankings" : "Experimental rankings"}</p>}
      </section>
      <section className={s.section} id="race-detail" aria-labelledby="race-title">
        <div className={s.sectionHead}><h2 id="race-title" aria-live="polite">{categories[active]}</h2>
          <span className={s.asOf}>{checkpoints[checkpoint]} · {dayLabel(end.at)}</span></div>
        <div className={s.raceLayout}>
          <ol className={s.lineup} data-picture={active === "best_picture"} aria-label={demonstration
            ? snapshot ? "Fixture nominees with simulated ranks" : "Fixture nominees, confirmed-nominee fallback"
            : snapshot ? "Ranked nominees" : "Confirmed nominees, in alphabetical order"}>
            {sorted(race, snapshot).map(n => {
              const rank = snapshot?.ranks[n.id];
              return <li key={n.id}>
                <Artwork nominee={n} />
                <div className={s.nominee}>
                  {rank && <span className={s.rank}>#{rank}{ties.filter(i => i === rank).length > 1 && <small>Tie</small>}</span>}
                  {n.profile ? <a href={n.profile}><strong>{titleOf(n)}</strong></a> : <strong>{titleOf(n)}</strong>}
                  {n.person && <p><em>{n.title}</em>{n.role && <span> · {n.role}</span>}</p>}
                  <Recognition nominee={n} until={raceDate} demonstration={!!demonstration} />
                </div>
              </li>;
            })}
          </ol>
          <aside className={s.side}>
            {!!latest.length && <section aria-label={demonstration ? "Recent demo developments" : "Recent developments"}>
              <h4>Recent developments</h4><ul>{latest.map(item => <li key={item.id}>
                <time dateTime={item.at}>{dayLabel(item.at)}</time>
                <span><strong>{item.headline}</strong><br />{item.description}</span>
              </li>)}</ul></section>}
            <RaceCalendar events={eventList} at={raceDate} demonstration={!!demonstration} />
            {snapshot && history.length === 1 && <p className={s.explanation}>{demonstration
              ? "Opening demonstration ranks." : "Opening ranks. More checkpoints will appear as approved."}</p>}
          </aside>
        </div>
        {history.length > 1 && <RaceEvolution key={active} race={race} entries={history} events={eventList} demonstration={!!demonstration} />}
      </section>
      {active === "best_picture" && data.evaluation && <HowWeDid evaluation={data.evaluation} slate={race.nominees}
        forecastHref={archiveHref} cards={evaluationCards} demonstration={!!demonstration} />}
      <footer className={s.footer}>{demonstration ? "Synthetic Academy nomination demonstration" : data.edition === "historical" ? "Recorded historical backtest"
        : data.edition === "synthetic" ? "Synthetic rehearsal" : "Official Academy nominees"}<span>The Screening Room</span></footer>
    </div>
  </ScreeningRoomFrame>;
}
