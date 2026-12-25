/** @type {Readonly<Record<string, string>>} */
const recognitionLabels = Object.freeze({
  jury: "Festival jury",
  audience: "Audience award",
  critics: "Independent critics’ award",
  specialty: "Specialty prize",
  poll: "Critics’ poll",
  "critics-selection": "Critics’ selection",
  editorial: "Editorial selection",
});
export { recognitionLabels };

const independent = new Set(["critics", "poll", "critics-selection"]);
const outcomes = new Set(["winner", "selected", "listed", "ranked", "recommended"]);
const dayLength = 86400000;

function recognitionIdentity(fact) {
  // The awarding panel owns this key even when several publishers report the result.
  return fact.observationId || fact.id;
}

export function festivalSignals(edition, workId, asOf) {
  if (!workId || !edition) return [];
  const row = edition.programme.find(item => item.workId === workId);
  const verified = new Map();
  function add(fact) {
    if (!fact.label || !fact.source?.url || (fact.date && fact.date > asOf)) return;
    if (!verified.has(fact.id)) verified.set(fact.id, fact);
  }
  for (const membership of row?.memberships ?? []) {
    if (membership.premiere) add({
      id: `premiere:${workId}:${membership.premiere.toLowerCase()}`,
      kind: "premiere", label: membership.premiere, source: membership.source,
    });
  }
  for (const fact of edition.distinctions ?? []) {
    if (fact.workId === workId && ["placement", "filmmaker"].includes(fact.kind)) add(fact);
  }
  for (const fact of edition.recognition) {
    if (fact.workId !== workId || !Object.hasOwn(recognitionLabels, fact.kind) ||
        !outcomes.has(fact.result.toLowerCase()) || !fact.category) continue;
    // Dated polls and selections need a named panel and a stated scope. A syndicated
    // copy never creates a second recognition or a wider assessment.
    if (["poll", "critics-selection"].includes(fact.kind) && (!fact.panel || !fact.scope || !fact.date)) continue;
    add({
      ...fact,
      id: recognitionIdentity(fact),
      label: `${fact.category} · ${fact.result}`,
    });
  }
  return [...verified.values()];
}

export function festivalHighlightReason(edition, workId, asOf, { start, end, noncompetitive = false }) {
  const signals = festivalSignals(edition, workId, asOf);
  const find = predicate => signals.find(predicate);
  const phase = asOf < start ? "before" : asOf > end ? "after" : "during";
  const placement = find(row => row.kind === "placement");
  const filmmaker = find(row => row.kind === "filmmaker");
  const premiere = find(row => row.kind === "premiere" && /^world premiere$/i.test(row.label));
  const editorial = find(row => row.kind === "editorial");
  const recentIndependent = find(row => independent.has(row.kind) && row.date &&
    row.date >= start && (Date.parse(asOf) - Date.parse(row.date)) / dayLength <= 30);
  const independentResult = find(row => independent.has(row.kind));
  const prize = find(row => (!noncompetitive || !["jury", "audience"].includes(row.kind)) &&
    ["jury", "audience", "specialty"].includes(row.kind) && row.result.toLowerCase() === "winner");

  if (phase === "before") return placement || premiere || prize || filmmaker || editorial;
  if (phase === "after") return prize || independentResult || placement || editorial;

  const screening = edition.screenings.find(item => item.workId === workId && item.date === asOf && item.featured &&
    item.status !== "cancelled" && item.status !== "withdrawn");
  return recentIndependent || (screening && { ...screening, label: `Screens today at ${screening.venue}` }) ||
    placement || prize || editorial;
}

export function orderFestivalHighlights(candidates, legacyHrefs) {
  // Recognition, current screenings, programme distinctions, editorial picks.
  // Within each group keep the approved curation order wherever it exists.
  const groups = [
    ["jury", "audience", "specialty", "critics", "poll", "critics-selection"],
    ["screening"],
    ["placement", "premiere", "filmmaker"],
    ["editorial"],
  ];
  const order = new Map(legacyHrefs.map((href, index) => [href, index]));
  return groups.flatMap(kinds => candidates.filter(item => kinds.includes(item.reasonKind))
    .sort((left, right) => (order.get(left.href) ?? Infinity) - (order.get(right.href) ?? Infinity) ||
      left.title.localeCompare(right.title)));
}
