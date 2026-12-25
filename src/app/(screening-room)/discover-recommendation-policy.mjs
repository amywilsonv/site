export const recommendationKeys = ["essential", "new-releases", "critics", "audience", "indies", "coming_soon"];

/** @typedef {{ id: string, achievement?: string, kind: string, panel: string, scope: string, outcome: string, category: string, recipient?: string, reason?: string, date: string, url: string, publisher: string, checked: string }} Observation */
/** @typedef {{ kind: string, territory: string, locality?: string, date: string, status: string, reissue?: boolean, specialty?: boolean, source: string, reviewBy?: string, url: string, publisher: string, checked: string }} Release */
/** @typedef {{ text: string, url: string }} LinkedCopy */
/** @typedef {{ id: string, route: string, trigger: string, group: string, signalDate: string, reason: LinkedCopy & { citations?: LinkedCopy[] }, viewingContext?: LinkedCopy }} Recommendation */

const DAY = 86400000;
const etDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
const displayDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const reviewDate = (now = new Date()) => etDate.format(now);

function timestamp(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return NaN;
  const date = Date.parse(value);
  return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === value ? date : NaN;
}

const age = (asOf, date) => (timestamp(asOf) - timestamp(date)) / DAY;
const within = (asOf, date, cutoff) => age(asOf, date) >= 0 && age(asOf, date) <= cutoff;
const due = (asOf, date) => date === undefined || age(asOf, date) <= 0;
const datedReview = (asOf, entry, days) =>
  entry?.reason?.trim() && entry.reviewBy && within(asOf, entry.reviewed, days) && due(asOf, entry.reviewBy);

function isPublicSource(source, asOf) {
  if (source?.rights !== "facts-and-link" || !source.organization?.trim() ||
      !within(asOf, source.checked, Infinity) || !due(asOf, source.reviewBy)) return false;
  return URL.canParse(source.url) && new URL(source.url).protocol === "https:";
}

function asVerified(record, sources, asOf) {
  const source = sources[record.source];
  if (!isPublicSource(source, asOf) || ["withdrawn", "disputed", "pending"].includes(record.status) ||
      !Number.isFinite(timestamp(record.date)) || !due(asOf, record.reviewBy)) return [];
  return [{ ...record, publisher: source.organization, url: source.url, checked: source.checked }];
}

/** @returns {{ observations: Observation[], releases: Release[], availability: Release[] }} */
export function recommendationEvidence(manifest, canonicalId, asOf) {
  const matches = manifest.films.filter(film => film.id === canonicalId);
  const primary = matches[0];
  if (!primary) return { observations: [], releases: [], availability: [] };
  const observations = matches.flatMap(row => row.observations).flatMap(row => asVerified(row, manifest.sources, asOf))
    .filter(row => row.panel && row.id && row.category && within(asOf, row.date, Infinity));
  const releases = matches.flatMap(row => row.releases).flatMap(row => asVerified(row, manifest.sources, asOf))
    .filter(row => row.territory === manifest.policy.territory && (
      (row.status === "scheduled" && age(asOf, row.date) < 0) ||
      (row.status === "opened" && within(asOf, row.date, Infinity))
    ));
  const availability = matches.flatMap(row => row.availability ?? [])
    .flatMap(row => asVerified(row, manifest.sources, asOf))
    .filter(row => row.territory === manifest.policy.territory && row.status === "active" &&
      row.reviewBy && within(asOf, row.date, Infinity) &&
      within(asOf, row.checked, manifest.policy.accessDays));
  return { observations: uniqueBy(observations, row => row.id), releases, availability };
}

const uniqueBy = (items, key) => [...new Map(items.map(item => [key(item), item])).values()];
const criticalKinds = new Set(["critics-association", "critics-poll", "festival-critics"]);
const substantiveKinds = new Set([...criticalKinds, "festival-jury", "film-award"]);
const substantiates = row => row.scope === "film" && substantiveKinds.has(row.kind) &&
  (row.outcome === "winner" || (row.kind === "critics-poll" && row.outcome === "listed"));
const publicOpening = row => row.status === "opened" && !row.reissue && ["theatrical", "subscription", "digital"].includes(row.kind);
function firstPerKind(rows) {
  const openings = new Map();
  for (const row of rows.toSorted((a, b) => a.date.localeCompare(b.date))) {
    if (!openings.has(row.kind)) openings.set(row.kind, row);
  }
  return [...openings.values()];
}
const recentFirst = (a, b) => b.date.localeCompare(a.date);

function independent(a, b, policy) {
  if (a.id === b.id || a.publisher === b.publisher || a.panel === b.panel || a.url === b.url) return false;
  if (criticalKinds.has(a.kind) && criticalKinds.has(b.kind)) {
    return policy.independentCriticalPanels.some(pair => pair.includes(a.panel) && pair.includes(b.panel));
  }
  return true;
}

function pairFor(rows, policy) {
  for (const [index, first] of rows.entries()) {
    const second = rows.slice(index + 1).find(candidate => independent(first, candidate, policy));
    if (second) return [first, second];
  }
  return [];
}

function reasonFor(row) {
  return row.reason || (row.outcome === "listed"
    ? `Selected for ${row.publisher}’s ${row.category}.`
    : `Won ${row.category} from ${row.publisher}.`);
}

function viewingContext(trigger, route) {
  if (route === "upcoming") return undefined; // The reason already includes the scheduled opening.
  const date = displayDate.format(timestamp(trigger.date));
  const location = trigger.locality || "the U.S.";
  const text = {
    theatrical: `Opened theatrically in ${location} on ${date}.`,
    subscription: `Debuted on ${trigger.publisher} in ${location} on ${date}.`,
    digital: `Released digitally in ${location} on ${date}.`,
    disc: `Released on disc on ${date} (${trigger.publisher}).`,
  }[trigger.kind];
  return text ? { text, url: trigger.url } : undefined;
}

function recommendation(id, route, trigger, signals, reason) {
  const primary = signals.find(row => row.reason) || signals[0];
  const citations = reason ? undefined : signals.map(row => ({ text: reasonFor(row), url: row.url }));
  return {
    id, route, trigger: trigger.date, group: primary?.publisher ?? trigger.publisher,
    signalDate: signals.map(row => row.date).sort().at(-1) ?? trigger.date,
    reason: { text: reason || citations.map(item => item.text).join(" "), url: primary?.url || trigger.url, citations },
    viewingContext: viewingContext(trigger, route),
  };
}

function evaluateFilm(film, manifest, asOf) {
  const { id, editor, radar } = film;
  const { policy } = manifest;
  const { observations, releases, availability } = recommendationEvidence(manifest, id, asOf);
  const qualifying = observations.filter(substantiates);
  const forEssential = qualifying.filter(row => within(asOf, row.date, policy.recognitionDays));
  const openings = firstPerKind(releases.filter(publicOpening)).sort(recentFirst);
  const festivalAccess = availability.filter(row => row.kind === "festival-screening");
  const trigger = [...openings, ...festivalAccess].filter(row => within(asOf, row.date, policy.recentDays)).sort(recentFirst)[0];
  const pair = pairFor(forEssential, policy);
  const exceptional = forEssential.find(row => row.achievement && policy.exceptionalAchievements.includes(row.achievement));
  const essential = trigger && (pair.length
    ? recommendation(id, "corroborated", trigger, pair)
    : exceptional ? recommendation(id, "exceptional", trigger, [exceptional])
    : datedReview(asOf, editor, policy.editorialDays) && editor.approvedBy?.trim()
      ? recommendation(id, "editor", trigger, [], `Editor’s pick · ${editor.reason}`) : null);

  const criticsPair = pairFor(qualifying.filter(row => criticalKinds.has(row.kind) &&
    within(asOf, row.date, policy.criticsEvidenceDays)), policy);
  const criticsTrigger = openings.find(row => within(asOf, row.date, policy.criticsReleaseDays));
  const critics = criticsTrigger && criticsPair.length
    ? recommendation(id, "critics", criticsTrigger, criticsPair) : null;

  const radarTrigger = [...releases, ...availability].find(row => row.source === radar?.releaseSource &&
    (row.specialty === true && row.status === "opened" || row.status === "active") &&
    within(asOf, row.date, policy.radarDays));
  const indies = radarTrigger && datedReview(asOf, radar, policy.editorialDays) && radar.rationale?.trim()
    ? recommendation(id, "radar", radarTrigger, [], radar.reason) : null;
  const opening = openings.find(row => within(asOf, row.date, 13));
  const releaseCopy = (row, upcoming) => {
    const date = displayDate.format(timestamp(row.date));
    const place = row.locality || "the U.S.";
    if (row.kind === "theatrical") return `${upcoming ? "Opens" : "Opened"} theatrically in ${place} on ${date}.`;
    if (row.kind === "subscription") return `${upcoming ? "Streams" : "Debuted"} on ${row.publisher} in ${place} on ${date}.`;
    return `${upcoming ? "Releases" : "Released"} digitally in ${place} on ${date}.`;
  };
  const upcoming = releases.filter(row => row.status === "scheduled" && !row.reissue &&
    ["theatrical", "subscription", "digital"].includes(row.kind) && age(asOf, row.date) >= -30)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const releaseCard = (row, pending) => ({ ...recommendation(id, "upcoming", row, [], releaseCopy(row, pending)),
    route: pending ? "upcoming" : "release" });
  return { essential, critics, indies, "new-releases": opening ? releaseCard(opening, false) : null,
    coming_soon: upcoming ? releaseCard(upcoming, true) : null };
}

function order(entries, key, manifest, asOf) {
  const overrides = (manifest.overrides ?? []).filter(row => row.category === key && datedReview(asOf, row, manifest.policy.editorialDays));
  const placements = new Map(overrides.map(row => [row.id, row.action]));
  const base = entries.filter(row => placements.get(row.id) !== "hold").sort((a, b) =>
    Number(placements.get(b.id) === "lead") - Number(placements.get(a.id) === "lead") ||
    Number(a.route === "editor") - Number(b.route === "editor") ||
    (key === "coming_soon" ? a.trigger.localeCompare(b.trigger) : b.trigger.localeCompare(a.trigger)) ||
    b.signalDate.localeCompare(a.signalDate) || a.id.localeCompare(b.id));
  if (key === "coming_soon") return base;

  // Prefer a different originating organization when adjacent choices have
  // the same source. This never admits a film or suppresses a qualifying one.
  const result = [];
  for (const row of base) {
    const last = result.at(-1);
    const prior = result.at(-2);
    if (last && prior?.group === last.group && last.group !== row.group && last.route === row.route &&
        !placements.has(last.id) && !placements.has(row.id)) result.splice(-1, 0, row);
    else result.push(row);
  }
  return result;
}

/** @returns {Record<string, Recommendation[]>} */
export function evaluateRecommendations(manifest, canonicalIds, asOf = reviewDate()) {
  const lists = Object.fromEntries(recommendationKeys.map(key => [key, []]));
  for (const film of uniqueBy(manifest.films.filter(row => canonicalIds.has(row.id)), row => row.id)) {
    for (const [key, entry] of Object.entries(evaluateFilm(film, manifest, asOf))) {
      if (entry) lists[key].push(entry);
    }
  }
  return Object.fromEntries(Object.entries(lists).map(([key, entries]) => [key, order(entries, key, manifest, asOf)]));
}
