export const categories = {
  best_picture: "Best Picture",
  best_director: "Best Director",
  best_actor: "Best Actor",
  best_actress: "Best Actress",
  best_supporting_actor: "Best Supporting Actor",
  best_supporting_actress: "Best Supporting Actress",
} as const;
export type Category = keyof typeof categories;
export const categoryOrder = Object.keys(categories) as Category[];
export const checkpoints = { nomination_day: "Nomination day", final_voting_close: "Voting close" } as const;
export type Checkpoint = keyof typeof checkpoints;
export type Recognition = { body: string; stage: "winner" | "nominee"; at: string; source: string | null };
export type Nominee = { id: string; filmId: string; title: string; person: string | null; role: string | null;
  art: { poster?: string; backdrop?: string }; portraits: string[]; profile: string | null; recognition: Recognition[] };
export type Snapshot = { checkpoint: Checkpoint; at: string; ranks: Record<string, number> };
export type Race = { id: Category; nominees: Nominee[]; snapshots: Snapshot[];
  events?: { label: string; at: string; source: string | null }[] };
export type Evaluation = { correct: string[]; unexpected: string[]; missed: string[]; forecast: string[]; at: string };
export type Review = { schema: "big6-website-review-v1" | "big6-website-confirmed-v1";
  edition: "historical" | "synthetic" | "official"; season: number;
  academy: string | null; hero: string | null; milestones: { label: string; checkpoint: Checkpoint; at: string }[];
  categories: Race[]; evaluation: Evaluation | null };

function shape(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).every(key => keys.includes(key));
}
const text = (value: unknown): value is string => typeof value === "string" && !!value.trim() && value.length <= 350;
const stamp = (value: unknown) => text(value) && /T.*(?:Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value));
const nullable = (value: unknown) => value === null || text(value);
const checkpoint = (value: unknown): value is Checkpoint => typeof value === "string" && Object.hasOwn(checkpoints, value);
const category = (value: unknown): value is Category => typeof value === "string" && Object.hasOwn(categories, value);
const origin = (value: unknown, hosts: string[]) => {
  if (!text(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && hosts.includes(url.hostname);
  } catch { return false; }
};
const artwork = (value: unknown) => origin(value, ["image.tmdb.org"]) &&
  /^https:\/\/image\.tmdb\.org\/t\/p\/(?:w185|w342|w1280)\/[A-Za-z0-9_.-]+$/.test(String(value));
const sourceHosts = ["www.oscars.org", "press.oscars.org", "awardsdatabase.oscars.org", "www.dga.org", "dga.org",
  "www.bafta.org", "bafta.org", "www.actorawards.org", "actorawards.org", "www.sagawards.org", "sagawards.org",
  "producersguild.org", "www.producersguild.org", "goldenglobes.com", "www.goldenglobes.com", "www.criticschoice.com"];

function nominee(n: unknown) {
  return shape(n, ["id", "filmId", "title", "person", "role", "art", "portraits", "profile", "recognition"])
    && [n.id, n.filmId, n.title].every(text) && nullable(n.person) && nullable(n.role)
    && shape(n.art, ["poster", "backdrop"]) && Object.values(n.art).every(artwork)
    && Array.isArray(n.portraits) && n.portraits.length <= 2 && n.portraits.every(artwork)
    && (n.profile === null || (text(n.profile) && /^\/screening-room\/film\.html\?id=\d+$/.test(n.profile)))
    && Array.isArray(n.recognition) && n.recognition.every(r =>
      shape(r, ["body", "stage", "at", "source"]) && text(r.body) && ["winner", "nominee"].includes(String(r.stage))
      && stamp(r.at) && (r.source === null || origin(r.source, sourceHosts)));
}

export function parseReview(value: unknown, mode: "review" | "official" = "review", now = Date.now()): Review | null {
  if (!shape(value, ["schema", "edition", "season", "academy", "hero", "milestones", "categories", "evaluation"])
    || (mode === "official"
      ? value.schema !== "big6-website-confirmed-v1" || value.edition !== "official" || value.season !== 2027
      : value.schema !== "big6-website-review-v1" || !["historical", "synthetic"].includes(String(value.edition))
        || !Number.isInteger(value.season) || Number(value.season) >= 2027)
    || (value.academy !== null && !origin(value.academy, ["www.oscars.org", "press.oscars.org"]))
    || (value.hero !== null && !artwork(value.hero))
    || !Array.isArray(value.milestones) || value.milestones.length !== 2
    || !value.milestones.every(m => shape(m, ["label", "checkpoint", "at"]) && text(m.label) && checkpoint(m.checkpoint) && stamp(m.at))
    || new Set(value.milestones.map(m => m.checkpoint)).size !== 2
    || !Array.isArray(value.categories) || value.categories.length !== 6) return null;
  if (value.evaluation !== null && (!shape(value.evaluation, ["correct", "unexpected", "missed", "forecast", "at"])
    || !stamp(value.evaluation.at) || !["correct", "unexpected", "missed", "forecast"].every(key => {
      const items = (value.evaluation as Record<string, unknown>)[key];
      return Array.isArray(items) && items.every(text);
    }))) return null;
  const milestones = value.milestones as Review["milestones"];
  const announced = Date.parse(milestones.find(m => m.checkpoint === "nomination_day")!.at);
  const close = Date.parse(milestones.find(m => m.checkpoint === "final_voting_close")!.at);
  if (announced >= close || (mode === "official" &&
    (!value.academy || announced < Date.parse("2027-01-21T00:00:00-05:00") || announced > now))) return null;
  for (const race of value.categories) {
    if (!shape(race, ["id", "nominees", "snapshots", "events"]) || !category(race.id) || !Array.isArray(race.nominees)
      || race.nominees.length !== (race.id === "best_picture" ? 10 : 5) || !race.nominees.every(nominee)
      || (race.events !== undefined && (!Array.isArray(race.events) || !race.events.every(event =>
        shape(event, ["label", "at", "source"]) && text(event.label) && stamp(event.at)
        && (event.source === null || origin(event.source, sourceHosts)))))
      || new Set(race.nominees.map(n => n.id)).size !== race.nominees.length
      || !Array.isArray(race.snapshots) || race.snapshots.length > 2
      || (value.edition === "synthetic" && race.snapshots.length)) return null;
    const ids = race.nominees.map(n => n.id);
    let earlier = -Infinity;
    for (const snapshot of race.snapshots) {
      if (!shape(snapshot, ["checkpoint", "at", "ranks"]) || !checkpoint(snapshot.checkpoint)
        || !stamp(snapshot.at) || typeof snapshot.at !== "string" || Date.parse(snapshot.at) <= earlier
        || (mode === "official" && Date.parse(snapshot.at) > now)
        || snapshot.at !== milestones.find(m => m.checkpoint === snapshot.checkpoint)?.at
        || !shape(snapshot.ranks, ids) || Object.keys(snapshot.ranks).length !== ids.length) return null;
      const ranks = Object.values(snapshot.ranks).map(Number).sort((a, b) => a - b);
      if (!Object.values(snapshot.ranks).every(Number.isInteger) || new Set(ranks).size < 2
        || ranks.some((rank, index) => (index === 0 || rank !== ranks[index - 1]) && rank !== index + 1)) return null;
      earlier = Date.parse(snapshot.at);
    }
  }
  if (new Set(value.categories.map(r => r.id)).size !== 6) return null;
  return value as Review;
}

export function publicationPolicy(env: Record<string, string | undefined>) {
  const publicLayout = env.SCREENING_ROOM_V3_PUBLIC === "1" && env.SCREENING_ROOM_V3_OFFICIAL_NOMINEES === "1"
    && env.SCREENING_ROOM_BIG_SIX_PUBLIC === "1";
  return {
    localReview: env.NODE_ENV === "development" && env.SCREENING_ROOM_BIG_SIX_REVIEW === "1"
      && env.VERCEL !== "1" && !env.VERCEL_ENV,
    rankings: env.SCREENING_ROOM_BIG_SIX_RANKING_PREVIEW !== "0",
    publicLayout,
    publicRankings: publicLayout && env.SCREENING_ROOM_BIG_SIX_PUBLIC_RANKINGS === "1",
    // Probability release needs a separately approved schema and publication path.
    publicProbabilities: false,
  } as const;
}

export function parseRankApproval(value: unknown, packagePin: string) {
  if (!shape(value, ["schema", "packageSha256", "approved"]) || value.schema !== "big6-rank-approval-v1"
    || value.packageSha256 !== packagePin || !Array.isArray(value.approved) || value.approved.length > 8) return null;
  const keys = new Set<string>();
  for (const pair of value.approved) {
    if (!shape(pair, ["category", "checkpoint"]) || !category(pair.category) || !checkpoint(pair.checkpoint)
      || (pair.checkpoint === "nomination_day" && pair.category !== "best_picture" && pair.category !== "best_actress")) return null;
    const key = `${pair.category}/${pair.checkpoint}`;
    if (keys.has(key)) return null;
    keys.add(key);
  }
  return keys;
}

export function filterRankings(data: Review, enabled: boolean, now = Date.now()): Review {
  const closeSources = {
    best_picture: ["Producers Guild"], best_director: ["Directors Guild"],
    best_actor: ["Actor Awards", "BAFTA"], best_actress: ["Actor Awards", "BAFTA"],
    best_supporting_actor: ["Actor Awards", "BAFTA"], best_supporting_actress: ["Actor Awards"],
  };
  return { ...data, categories: data.categories.map(race => ({ ...race,
    nominees: race.nominees.map(n => ({
      ...n, recognition: data.edition === "official" ? n.recognition.filter(r => Date.parse(r.at) <= now) : n.recognition,
    })),
    snapshots: enabled ? race.snapshots.filter(snap => snap.checkpoint === "nomination_day"
      ? race.id === "best_picture" || race.id === "best_actress"
      : data.edition !== "official" || race.nominees.some(n => n.recognition.some(r =>
        r.stage === "winner" && closeSources[race.id].includes(r.body) && Date.parse(r.at) <= Date.parse(snap.at)))) : [],
  })) };
}
