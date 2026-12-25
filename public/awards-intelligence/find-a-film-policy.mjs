export const moods = [
  ["moving", "Heartfelt"], ["laugh", "Funny"], ["romance", "Romantic"],
  ["unsettling", "Suspenseful"], ["escape", "Escapist"], ["think", "Thought-provoking"],
];
export const runtimes = [
  ["short", "Under 90 min"], ["mid", "90–120 min"], ["long", "121+ min"],
];

export const dimensions = ["mood", "runtime", "era"];

const yearInNewYork = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric" });

export function currentEra({ recentYears, modernFrom }, now = new Date()) {
  const recentThrough = Number(yearInNewYork.format(now));
  return { recentThrough, recentFrom: recentThrough - recentYears + 1, modernFrom };
}

export const eras = ({ recentFrom, recentThrough, modernFrom }) => [
  ["recent", `${recentFrom}–${recentThrough}`],
  ["modern", `${modernFrom}–${recentFrom - 1}`],
  ["older", `Before ${modernFrom}`],
];

export function eraOf(year, { recentFrom, recentThrough, modernFrom }) {
  if (!Number.isInteger(year) || year < 1 || year > recentThrough) return "";
  return year >= recentFrom ? "recent" : year >= modernFrom ? "modern" : "older";
}

export function runtimeOf(minutes) {
  if (!Number.isInteger(minutes) || minutes < 1) return "";
  return minutes < 90 ? "short" : minutes <= 120 ? "mid" : "long";
}

export function readChoices(params) {
  return Object.fromEntries([["mood", moods], ["runtime", runtimes], ["era", [["recent"], ["modern"], ["older"]]]]
    .map(([key, choices]) => [key, choices.some(([choice]) => choice === params.get(key)) ? params.get(key) : ""]));
}

export function findFilms(films, choices, era) {
  return films.filter(film =>
    (!choices.mood || Object.hasOwn(film.moods, choices.mood)) &&
    (!choices.runtime || runtimeOf(film.runtime) === choices.runtime) &&
    (!choices.era || eraOf(film.year, era) === choices.era));
}

export function presentFilms(matches, choices, era, step, limit) {
  const offset = step % (matches.length || 1);
  const rotated = [...matches.slice(offset), ...matches.slice(0,offset)];
  if (choices.era || rotated.length < 2) return rotated.slice(0,limit);

  // Round-robin across available eras, preserving editorial order within each.
  const groups = new Map();
  for (const film of rotated) {
    const group = eraOf(film.year, era);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(film);
  }
  const result = [];
  while (groups.size && result.length < limit) {
    for (const [group, films] of groups) {
      if (result.length >= limit) break;
      result.push(films.shift());
      if (!films.length) groups.delete(group);
    }
  }
  return result;
}

export function alternateFilmStep(matches, choices, era, step, limit, random, current = presentFilms(matches, choices, era, step, limit)) {
  if (matches.length < 2) return step;
  const shown = new Set(current.map(film => film.id));
  const options = [];
  for (let distance = 1; distance < matches.length; distance++) {
    const offset = (step + distance) % matches.length;
    const group = presentFilms(matches, choices, era, offset, limit);
    if (group[0]?.id === current[0]?.id) continue;
    options.push({ offset, repeats: group.filter(film => shown.has(film.id)).length });
  }
  const least = Math.min(...options.map(option => option.repeats));
  const best = options.filter(option => option.repeats === least);
  return best[random ? Math.floor(random() * best.length) : 0]?.offset ?? step;
}

export function presentFilmGroup(matches, choices, era, step, limit, skipIds) {
  if (!skipIds.length) return presentFilms(matches, choices, era, step, limit);
  const skipped = new Set(skipIds);
  const fresh = matches.filter(film => !skipped.has(film.id));
  const group = presentFilms(fresh, choices, era, step, limit);
  if (group.length === limit) return group;
  const repeats = matches.filter(film => skipped.has(film.id));
  return [...group, ...presentFilms(repeats, choices, era, step, limit - group.length)];
}

export function featureFilm(group, film) {
  if (!film || film.id === group[0]?.id) return group;
  const index = group.findIndex(item => item.id === film.id);
  const result = [...group];
  if (index > 0) result[index] = group[0];
  result[0] = film;
  return result;
}
