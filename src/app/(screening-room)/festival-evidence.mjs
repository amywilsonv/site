// The read-side projection for registry-linked festival assertions. No collection or
// identity creation happens here. A source work key is local to its festival edition.
const publicationStates = new Set(["unannounced", "partial", "announced", "unknown", "verified-absence"]);
const factTypes = new Set(["edition", "identity", "coverage", "selection", "screening", "access", "recognition", "distinction", "milestone"]);
const isDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const https = value => URL.canParse(value) && new URL(value).protocol === "https:";
const datedPublication = source => {
  if (source.publishedPrecision === "unknown") return source.published === null;
  if (source.publishedPrecision === "month") return /^\d{4}-(?:0[1-9]|1[0-2])$/.test(source.published);
  return isDate(source.published);
};

export function editionEvidence(manifest, editionKey, asOf, audience = "private") {
  if (manifest.version !== 1 || !isDate(asOf)) throw new Error("Invalid festival evidence contract or date");
  const edition = manifest.editions[editionKey];
  if (!edition) return null;
  if (edition.programmeURL && !https(edition.programmeURL)) throw new Error(`Invalid programme URL: ${editionKey}`);
  const active = new Map();
  const revisions = new Set();
  for (const fact of edition.facts) {
    const source = manifest.sources[fact.source];
    if (!source || !https(source.url) || !datedPublication(source) || !isDate(source.observed) || !Array.isArray(source.uses) ||
        !factTypes.has(fact.type) || !fact.id || !fact.key || !source.reviewer) {
      throw new Error(`Invalid evidence for ${editionKey}: ${fact.id}`);
    }
    const publicationCutoff = source.publishedPrecision === "month" ? asOf.slice(0, 7) : asOf;
    if (!source.uses.includes(audience) || (source.published && source.published > publicationCutoff) ||
        source.observed > asOf) continue;
    if (revisions.has(fact.id)) throw new Error(`Duplicate revision: ${fact.id}`);
    revisions.add(fact.id);
    const key = `${fact.type}:${fact.key}`;
    const prior = active.get(key);
    if (prior && prior.id !== fact.supersedes) throw new Error(`Conflicting revision: ${fact.id}`);
    if (!prior && fact.supersedes) continue; // A revision never escapes a withheld foundation.
    if (fact.type === "coverage" && !publicationStates.has(fact.state)) throw new Error(`Invalid coverage: ${fact.id}`);
    if (fact.type === "coverage" && fact.state === "verified-absence" && !fact.scope) {
      throw new Error(`Explicit scope required for verified absence: ${fact.id}`);
    }
    active.set(key, { ...fact, source });
  }
  const visible = [...active.values()].filter(fact => !fact.withdrawn);
  const identityLinks = new Map(visible.filter(fact => fact.type === "identity").map(fact => [fact.workKey, fact]));
  const byType = type => visible.filter(fact => fact.type === type).map(fact => {
    const identity = identityLinks.get(fact.workKey);
    if (!identity) return fact;
    return { ...fact, identityRevision: identity.id, registryFilmId: identity.registryFilmId, workId: fact.workId ?? identity.workId };
  });
  const selections = byType("selection");
  const programme = new Map();
  for (const row of selections) {
    const key = row.workId || row.workKey;
    if (!key || !row.title || !row.section || !row.format) throw new Error(`Invalid selection: ${row.id}`);
    const entry = programme.get(key) ?? {
      key, title: row.title, workId: row.workId, registryFilmId: row.registryFilmId, format: row.format, directors: row.directors ?? [],
      countries: row.countries ?? [], aliases: [], sections: [], memberships: [], screenings: [], recognition: [],
      access: [],
    };
    if (entry.format !== row.format) throw new Error(`Conflicting work formats: ${key}`);
    if (entry.title !== row.title && !entry.aliases.includes(row.title)) entry.aliases.push(row.title);
    for (const alias of row.aliases ?? []) if (!entry.aliases.includes(alias)) entry.aliases.push(alias);
    if (!entry.sections.includes(row.section)) entry.sections.push(row.section);
    entry.memberships.push({ id: row.id, section: row.section, premiere: row.premiere, source: row.source });
    programme.set(key, entry);
  }
  const screenings = byType("screening");
  const access = byType("access");
  const recognition = byType("recognition");
  for (const row of programme.values()) {
    row.screenings = screenings.filter(item => (item.workId || item.workKey) === row.key);
    row.access = access.filter(item => (item.workId || item.workKey) === row.key);
    row.recognition = recognition.filter(item => (item.workId || item.workKey) === row.key);
  }
  const coverage = byType("coverage");
  const calendar = byType("edition").find(fact => fact.key === "calendar");
  if (calendar && (!isDate(calendar.start) || !isDate(calendar.end) || calendar.end < calendar.start ||
      !calendar.place || !calendar.zone || !https(calendar.editionURL))) {
    throw new Error(`Invalid edition calendar: ${calendar.id}`);
  }
  if (calendar) new Intl.DateTimeFormat("en", { timeZone: calendar.zone });
  return {
    programmeURL: edition.programmeURL,
    calendar,
    distinctions: byType("distinction"),
    zone: calendar?.zone ?? edition.zone,
    state: coverage.find(fact => fact.key === "edition")?.state ?? "unknown",
    coverage, screenings, access, recognition, milestones: byType("milestone").sort((a,b) => a.date.localeCompare(b.date)),
    selections,
    programme: [...programme.values()].sort((a,b) => a.title.localeCompare(b.title)),
  };
}

const normalize = value => value.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
export function filterFestivalProgramme(rows, section, query) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  return rows.filter(row => (!section || row.sections.includes(section)) && terms.every(term =>
    normalize([row.title, ...(row.aliases ?? []), ...(row.directors ?? [])].join(" ")).includes(term)));
}
