import { recommendationEvidence } from "./discover-recommendation-policy.mjs";

const day = 86_400_000;
const recent = (asOf, date, limit) => {
  const age = (Date.parse(asOf) - Date.parse(date)) / day;
  return age >= 0 && age <= limit;
};
const latest = (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
const approvedText = row => row && { text: row.reason.citations?.[0]?.text || row.reason.text,
  url: row.reason.citations?.[0]?.url || row.reason.url };
const releaseDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function selectHighlights(manifest, lists, asOf) {
  const essential = lists.essential || [];
  const ids = [...new Set([...essential, ...(lists.critics || [])].map(row => row.id))];
  const rows = ids.map(id => ({ id, ...recommendationEvidence(manifest, id, asOf) }));
  const winners = (kind, limit, eligible = ids) => rows
    .filter(row => eligible.includes(row.id))
    .flatMap(row => row.observations.filter(item => item.scope === "film" && item.outcome === "winner" &&
      item.kind === kind && recent(asOf, item.date, limit)).map(item => ({
      id: row.id, date: item.date, reason: { text: item.reason || `Won ${item.category} from ${item.publisher}.`, url: item.url },
    }))).sort(latest);
  const opened = rows.flatMap(row => row.releases.filter(item => item.status === "opened" && !item.reissue &&
    ["theatrical", "subscription"].includes(item.kind) && recent(asOf, item.date, 21)).map(item => {
    const timing = releaseDate.format(Date.parse(item.date));
    const text = item.kind === "subscription" ? `Debuted on ${item.publisher} in the U.S. on ${timing}.`
      : `Opened theatrically in ${item.locality || "the U.S."} on ${timing}.`;
    return { id: row.id, date: item.date, reason: { text, url: item.url } };
  })).sort(latest);

  const slots = [
    [...(lists.critics || []).map(row => ({ id: row.id, reason: approvedText(row) })),
      ...winners("critics-association", 35)],
    winners("festival-jury", 120, essential.map(row => row.id)),
    (lists.indies || []).map(row => ({ id: row.id, reason: approvedText(row) })),
    (lists.coming_soon || []).map(row => ({ id: row.id, reason: approvedText(row) })),
    opened,
    winners("film-award", 35),
  ];
  const highlights = [];
  const used = new Set();
  for (const slot of slots) {
    const film = slot.find(row => !used.has(row.id) && row.reason?.text && row.reason.url);
    if (!film) continue;
    used.add(film.id);
    highlights.push(film);
    if (highlights.length === 4) break;
  }
  return highlights;
}
