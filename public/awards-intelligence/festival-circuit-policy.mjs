const day = 86_400_000;
const distance = (earlier, later) => (Date.parse(later) - Date.parse(earlier)) / day;

export function circuitToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

function recent(event, today, days) {
  return Boolean(event && distance(event.date, today) >= 0 && distance(event.date, today) <= days);
}

export function circuitStatus(edition, today) {
  if (today < edition.start) return "Upcoming";
  if (today <= edition.end) return "Underway";
  return "Completed";
}

export function officialProgrammeStatus(edition, today) {
  const announced = edition.officialAnnouncement;
  if (announced?.date && announced.date > today) return "Not yet announced";
  if (announced?.state === "partial") return "Programme partially announced";
  if (announced?.state === "announced" || edition.lineup?.date <= today) return "Programme announced";
  if (announced?.state === "unannounced") return "Not yet announced";
  return "Programme status unconfirmed";
}

const rollingIn = (edition, today) => edition.confirmed !== false && (
  distance(today, edition.start) <= 90 ||
  (edition.officialAnnouncement?.date ?? edition.lineup?.date) <= today
);

export function selectCircuit(festivals, today, policy) {
  const entries = festivals.flatMap(festival => {
    const edition = preferredEdition(festival, today);
    return edition ? [{ festival, edition }] : [];
  });
  const earlier = (a, b) => a.edition.start.localeCompare(b.edition.start) || a.festival.id.localeCompare(b.festival.id);
  const active = entries.filter(({ edition }) => circuitStatus(edition, today) === "Underway").sort((a,b) => earlier(b,a));
  const upcoming = entries.filter(({ edition }) => circuitStatus(edition, today) === "Upcoming").sort(earlier);
  const announced = upcoming.filter(({ edition }) => rollingIn(edition, today) &&
    recent(edition.officialAnnouncement ?? edition.lineup, today, policy.lineupDays));
  const near = upcoming.filter(({ edition }) => rollingIn(edition, today));
  const past = entries.filter(({ edition }) => circuitStatus(edition, today) === "Completed")
    .sort((a,b) => b.edition.end.localeCompare(a.edition.end) || earlier(a,b));
  const results = past.filter(({ edition }) => recent(edition.results, today, policy.resultsDays))
    .sort((a,b) => b.edition.results.date.localeCompare(a.edition.results.date) || earlier(a,b));
  return { selection: active[0] || announced[0] || results[0] || near[0] || past[0] || upcoming[0], next: upcoming[0] };
}

export function circuitPosition(date) {
  const [year, month, dateOfMonth] = date.split("-").map(Number);
  const monthDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return ((month - 1) + (dateOfMonth - .5) / monthDays) / 12 * 100;
}

export function programmeIsPublic(edition, today) {
  const published = edition.lineup?.date || (edition.films?.length ? edition.start : "");
  return Boolean(published && today >= published);
}

export function preferredEdition(festival, today) {
  const confirmed = festival.editions.filter(edition => edition.confirmed !== false);
  const active = confirmed.filter(edition => circuitStatus(edition, today) === "Underway")
    .sort((a,b) => b.start.localeCompare(a.start))[0];
  const next = confirmed.filter(edition => circuitStatus(edition, today) === "Upcoming")
    .sort((a,b) => a.start.localeCompare(b.start))[0];
  const latest = confirmed.filter(edition => circuitStatus(edition, today) === "Completed")
    .sort((a,b) => b.end.localeCompare(a.end))[0];
  return active || (next && rollingIn(next, today) ? next : latest || next);
}

export function wallFilms(edition, today, policy = { awardsDays: 90, wallLimit: 10 }) {
  if (!programmeIsPublic(edition, today)) return [];
  const resultsPublished = Boolean(edition.results && today >= edition.results.date);
  const underway = today >= edition.start && today <= edition.end;
  const films = (edition.films || []).filter(film => !film.availableFrom || film.availableFrom <= today).map(film => {
    const festivalPrize = resultsPublished ? film.prize : undefined;
    const evidence = (film.seasonEvidence || []).filter(row => row.checked <= today);
    const current = evidence.filter(row => underway
      ? row.kind === "festival-critics" && row.date >= edition.start && recent(row, today, policy.resultsDays)
      : today > edition.end && row.kind !== "festival-critics" && row.date > edition.end && recent(row, today, policy.awardsDays))
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const scheduled = underway && film.screenings?.some(date =>
      date >= edition.start && date <= edition.end && Math.abs(distance(today, date)) <= 1);
    const namedSlot = /\b(?:opening night|centerpiece|closing night|premiere)\b/i.test(film.section);
    const tier = festivalPrize ? 0 : current ? 1 : scheduled ? 2 : namedSlot ? 3 : 4;
    const recognition = festivalPrize || (current && `${current.category} · ${current.publisher}`);
    return { ...film, festivalPrize, recognition, tier };
  });
  return films.sort((a, b) => a.tier - b.tier).slice(0, policy.wallLimit);
}

export function circuitWall(festival, edition, today, policy) {
  if (today >= edition.start || programmeIsPublic(edition, today)) {
    return { edition, films: wallFilms(edition, today, policy) };
  }
  const previous = festival.editions.filter(item => item.end < today && item.end < edition.start)
    .sort((a, b) => b.end.localeCompare(a.end));
  for (const item of previous) {
    const films = wallFilms(item, today, policy);
    if (films.length) return { edition: item, films };
  }
  return { edition, films: [] };
}

export function festivalEditionHref(festival, year) {
  return `/screening-room/festivals/${festival}/${year}`;
}

export function formatEditionDates(edition) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
  }).formatRange(new Date(edition.start), new Date(edition.end));
}
