import type { RankObservation } from "./presentation";

const day = 86400000;

// These ticks describe the calendar scale. Only the supplied entries produce points.
export function forecastDateTicks(first: string, last: string, compact: boolean) {
  const start = Date.parse(first), end = Date.parse(last);
  const fractions = compact ? [.5] : [.25, .5, .75];
  const middle = end - start >= day * (compact ? 4 : 8) ? fractions.map(fraction => {
    const at = start + (end - start) * fraction;
    return new Date(Math.floor(at / day) * day + day / 2).toISOString();
  }) : [];
  return [first, ...middle, last];
}

export function milestoneName(label: string) {
  if (/PGA\b|Producers Guild/i.test(label)) return "PGA";
  if (/DGA\b|Directors Guild/i.test(label)) return "DGA";
  if (/BAFTA/i.test(label)) return "BAFTA";
  if (/\bSAG\b|Actor Awards/i.test(label)) return "Actor Awards";
  return label;
}

export function latestRankMovement(entries: RankObservation[]) {
  const latest = entries.at(-1)!;
  if (latest.carried) return [];
  const previous = entries.slice(0, -1).findLast(entry => !entry.carried);
  if (!previous) return [];
  return Object.entries(latest.ranks).flatMap(([id, rank]) => {
    const before = previous.ranks[id];
    return before && rank && before !== rank ? [{ id, before, rank, at: previous.at }] : [];
  }).sort((a, b) => Math.abs(b.before - b.rank) - Math.abs(a.before - a.rank));
}
