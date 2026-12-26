"use client";

import { useEffect, useRef, useState } from "react";
import type { Race } from "./contract";
import { dayLabel, titleOf, type Milestone, type RankObservation } from "./presentation";
import { forecastDateTicks, latestRankMovement, milestoneName } from "./race-chart-labels";
import s from "./big-six.module.css";

const colors = ["#861d43", "#20566f", "#815507", "#355d42", "#694278", "#9e442d", "#3e5a61", "#973d6c", "#3e7053", "#514886"];
const symbols = ["●", "■", "◆"];
const names = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

function ObservationMark({ index, carried }: { index: number; carried?: boolean }) {
  const fill = carried ? "#f7efe6" : "currentColor";
  const stroke = carried ? "currentColor" : "#fff4ea";
  switch (index % symbols.length) {
    case 1: return <rect x="-4.5" y="-4.5" width="9" height="9" fill={fill} stroke={stroke} />;
    case 2: return <path d="M 0 -6 L 6 0 L 0 6 L -6 0 Z" fill={fill} stroke={stroke} />;
    default: return <circle r="4.7" fill={fill} stroke={stroke} />;
  }
}

export function RaceEvolution({ race, entries, events, demonstration }: {
  race: Race; entries: RankObservation[]; events: Milestone[]; demonstration: boolean;
}) {
  const first = entries[0], latest = entries.at(-1)!;
  const contenders = [...race.nominees].sort((a, b) =>
    (first.ranks[a.id] ?? Infinity) - (first.ranks[b.id] ?? Infinity) || titleOf(a).localeCompare(titleOf(b), "en"));
  const [selected, setSelected] = useState(() => contenders.slice(0, 2).map(n => n.id));
  const [inspection, setInspection] = useState<{ id: string; at: string } | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const [plotWidth, setPlotWidth] = useState(0);
  useEffect(() => {
    const element = plot.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setPlotWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const latestSelected = contenders.filter(n => selected.includes(n.id) && latest.ranks[n.id]);
  const labelLines = plotWidth >= 630 && latestSelected.length > 0 && selected.length <= 3;
  const right = labelLines ? 496 : 690;
  const labels = new Map<number, string[]>();
  for (const nominee of latestSelected) {
    const rank = latest.ranks[nominee.id]!;
    labels.set(rank, [...(labels.get(rank) ?? []), titleOf(nominee)]);
  }
  const start = Date.parse(first.at);
  const end = Date.parse(latest.at);
  const x = (at: string) => 43 + (Date.parse(at) - start) / (end - start) * (right - 43);
  const y = (rank: number) => 36 + (rank - 1) / (race.nominees.length - 1) * 208;
  const markers = events.filter(event => Date.parse(event.at) > start && Date.parse(event.at) < end);
  const markerDates = [...new Set(markers.map(event => event.at))];
  const leaders = contenders.filter(n => latest.ranks[n.id] === 1).map(titleOf);
  const movement = latestRankMovement(entries)[0];
  const mover = movement && contenders.find(n => n.id === movement.id);
  const points = contenders.flatMap((n, index) => selected.includes(n.id) ? [{
    n, index, samples: entries.flatMap(entry => {
      const rank = entry.ranks[n.id];
      return rank ? [{ entry, rank, tied: Object.values(entry.ranks).filter(value => value === rank).length > 1 }] : [];
    }),
  }] : []);
  const inspected = points.find(line => line.n.id === inspection?.id);
  const sample = inspected?.samples.find(value => value.entry.at === inspection?.at);
  const evidence = inspected?.n.recognition.filter(r => r.source && Date.parse(r.at) <= Date.parse(sample?.entry.at ?? ""))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  return <section id="rank-history" className={s.evolution} aria-labelledby="history-title">
    <h3 id="history-title">{demonstration ? "Demo Race Evolution" : "Race Evolution"}</h3>
    <p className={s.evolutionSubtitle}>Track how predicted winner rankings change over time.</p>
    <div className={s.evolutionLayout}>
      <div className={s.plotColumn}>
        <div className={s.chart} ref={plot}>
          <p className={s.chartAxis}>Predicted winner rank <span>1 is highest</span></p>
          <svg viewBox="0 0 720 285" role="group" aria-label={demonstration ? "Simulated predicted winner ranks by date" : "Predicted winner ranks by forecast date"}>
            {race.nominees.map((_, i) => <g key={i} aria-hidden="true">
              <line x1="43" x2={right} y1={y(i + 1)} y2={y(i + 1)} stroke="#d7c8bb" />
              <text x="12" y={y(i + 1) + 4} fill="#584b44" className={s.axisLabel}>{i + 1}</text>
            </g>)}
            {markerDates.map(at => <line key={at} aria-hidden="true" x1={x(at)} x2={x(at)} y1="26" y2="244"
              stroke="#947b67" strokeDasharray="2 5" vectorEffect="non-scaling-stroke" />)}
            {points.map(({ n, index, samples }) => <g key={n.id} color={colors[index]}>
              {entries.slice(1).map((entry, i) => {
                const previous = entries[i], a = previous.ranks[n.id], b = entry.ranks[n.id];
                return a && b ? <line key={entry.at} x1={x(previous.at)} y1={y(a)} x2={x(entry.at)} y2={y(b)}
                  stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke"
                  strokeDasharray={entry.carried ? "4 4" : undefined} /> : null;
              })}
              {samples.map(({ entry, rank, tied }) => <g key={entry.at} className={s.point} role="button" tabIndex={0}
                aria-label={`${titleOf(n)}, ${dayLabel(entry.at)}, rank ${rank}${tied ? ", tied" : ""}${entry.carried ? ", carried forward" : ""}`}
                transform={`translate(${x(entry.at)},${y(rank)})`}
                onClick={() => setInspection({ id: n.id, at: entry.at })}
                onPointerEnter={() => setInspection({ id: n.id, at: entry.at })}
                onFocus={() => setInspection({ id: n.id, at: entry.at })}
                onKeyDown={event => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setInspection({ id: n.id, at: entry.at });
                  }
                }}>
                <circle r="14" fill="transparent" />
                <ObservationMark index={index} carried={entry.carried} />
              </g>)}
            </g>)}
            {forecastDateTicks(first.at, latest.at, plotWidth < 480).map((at, i, ticks) => <text key={at} x={x(at)} y="269"
              textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"} className={s.axisLabel} fill="#584b44"
              aria-hidden="true">{dayLabel(at)}</text>)}
            {labelLines && [...labels].map(([rank, group]) => {
              const tied = contenders.filter(n => latest.ranks[n.id] === rank).length > 1;
              const label = `#${rank}${tied ? " (tie)" : ""} · ${names.format(group)}`;
              const text = label.length > 31 ? label.slice(0, 30).trimEnd() + "…" : label;
              return <text key={rank} x={right + 12} y={y(rank) + 4} className={s.endLabel} fill="#40342f">
                <title>{label}</title>{text}
              </text>;
            })}
          </svg>
        </div>
        {!!markers.length && <ul className={s.markerList} aria-label="Awards milestones on the chart">
          {markers.map(event => <li key={event.at + event.label}>
            <strong title={event.label}>{milestoneName(event.label)}</strong> <time dateTime={event.at}>{dayLabel(event.at)}</time>
          </li>)}
        </ul>}
        <p className={s.chartKey}>Points show forecast checkpoints.{markers.length > 0 && " Dotted guides mark awards events."}
          {entries.some(entry => entry.carried) && " Dashed segments show ranks carried forward."}</p>
        <p className={s.inspection} aria-live="polite">
          {inspected && sample ? <>
            <strong>{titleOf(inspected.n)}</strong> · {dayLabel(sample.entry.at)} · Rank {sample.rank}
            {sample.tied && " (tie)"}{sample.entry.carried && " · Carried forward"}
            {evidence && <> · {demonstration ? "Simulated evidence" : "Recorded evidence"}: {evidence.body} {evidence.stage === "winner" ? "win" : "nomination"}, {dayLabel(evidence.at)}</>}
          </> : selected.length ? "Inspect a point for its date and rank." : "Choose contenders to compare."}
        </p>
        {!!leaders.length && <p className={s.rankSummary}>
          <strong>{dayLabel(latest.at)} {leaders.length > 1 ? "leaders" : "leader"}:</strong> {names.format(leaders)}
          {leaders.length > 1 ? " (tied at #1)" : " (#1)"}
          {latest.carried && " · Carried forward"}
          {movement && mover && <>. {titleOf(mover)} moved from #{movement.before} to #{movement.rank} since {dayLabel(movement.at)}</>}.
        </p>}
      </div>
      <fieldset className={s.selector}>
        <legend>Compare contenders</legend>
        <p className={s.selectorCaption}>Latest displayed ranks · {dayLabel(latest.at)}</p>
        <div className={s.selectorActions}>
          <button type="button" onClick={() => setSelected(contenders.map(n => n.id))}>Select all</button>
          <button type="button" onClick={() => { setSelected([]); setInspection(null); }}>Clear all</button>
        </div>
        {contenders.map((n, index) => <button type="button" key={n.id} aria-pressed={selected.includes(n.id)}
          onClick={() => setSelected(values => values.includes(n.id) ? values.filter(id => id !== n.id) : [...values, n.id])}>
          <span aria-hidden="true" style={{ color: colors[index] }}>{symbols[index % symbols.length]}</span>
          <span>{titleOf(n)}</span><small aria-label={latest.ranks[n.id] ? `Latest displayed rank ${latest.ranks[n.id]}` : "No rank at this checkpoint"}>
            {latest.ranks[n.id] ? `#${latest.ranks[n.id]}` : "—"}</small>
        </button>)}
      </fieldset>
    </div>
    <details className={s.dataAlternative}>
      <summary>{demonstration ? "View simulated ranks as a table" : "View ranks as a table"}</summary>
      <div tabIndex={0}>
        <table>
          <caption className="sr-only">{demonstration ? "Simulated ranks at each recorded date" : "Ranks at each approved forecast checkpoint"}</caption>
          <thead><tr><th scope="col">Contender</th>{entries.map(entry => <th scope="col" key={entry.at}>{dayLabel(entry.at)}<br />{entry.label}</th>)}</tr></thead>
          <tbody>{points.map(({ n }) => <tr key={n.id}><th scope="row">{titleOf(n)}</th>
            {entries.map(entry => {
              const rank = entry.ranks[n.id];
              return <td key={entry.at}>{rank ? `#${rank}${Object.values(entry.ranks).filter(value => value === rank).length > 1 ? " (tie)" : ""}` : "No observation"}
                {rank && entry.carried ? " · carried forward" : null}</td>;
            })}</tr>)}</tbody>
        </table>
      </div>
    </details>
  </section>;
}
