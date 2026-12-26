import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { categoryOrder, filterRankings, parseRankApproval, parseReview, publicationPolicy } from "../src/app/(screening-room)/big-six/contract.ts";

const at = "2026-01-22T13:30:00Z";
const close = "2026-03-06T01:00:00Z";
const fixture = {
  schema: "big6-website-review-v1", edition: "historical", season: 2026, academy: null,
  hero: null, evaluation: null,
  milestones: [{ label: "Academy nominations", checkpoint: "nomination_day", at },
    { label: "Voting close", checkpoint: "final_voting_close", at: close }],
  categories: categoryOrder.map((id, x) => {
    const nominees = Array.from({ length: x === 0 ? 10 : 5 }, (_, i) => ({
      id: `${id}-${i}`, filmId: `film-${i}`, title: `Film ${i}`, person: null, role: null,
      art: {}, portraits: [], profile: null, recognition: [],
    }));
    return { id, nominees, snapshots: [{ checkpoint: "nomination_day", at,
      ranks: Object.fromEntries(nominees.map((n, i) => [n.id, i < 2 ? 1 : i + 1])) }] };
  }),
};

test("projection preserves genuine competition ties and independently masks ordinal views", () => {
  assert.ok(parseReview(fixture));
  assert.equal(filterRankings(fixture, true).categories[0].snapshots[0].ranks["best_picture-1"], 1);
  assert.equal(filterRankings(fixture, true).categories.find(r => r.id === "best_director").snapshots.length, 0);
  assert.ok(filterRankings(fixture, false).categories.every(r => r.snapshots.length === 0));
  const invalid = structuredClone(fixture);
  invalid.categories[0].snapshots[0].ranks["best_picture-2"] = 2;
  assert.equal(parseReview(invalid), null);
});

test("rank and probability publication gates are independent and previews are local only", () => {
  const env = { SCREENING_ROOM_BIG_SIX_PUBLIC: "1", SCREENING_ROOM_V3_PUBLIC: "1", SCREENING_ROOM_V3_OFFICIAL_NOMINEES: "1" };
  assert.equal(publicationPolicy(env).publicRankings, false);
  assert.equal(publicationPolicy({ ...env, SCREENING_ROOM_BIG_SIX_PUBLIC_RANKINGS: "1" }).publicRankings, true);
  assert.equal(publicationPolicy({ ...env, SCREENING_ROOM_BIG_SIX_PUBLIC_RANKINGS: "1" }).publicProbabilities, false);
  assert.equal(publicationPolicy({ ...env, SCREENING_ROOM_BIG_SIX_PUBLIC_PROBABILITIES: "1" }).publicRankings, false);
  assert.equal(publicationPolicy({ NODE_ENV: "production", SCREENING_ROOM_BIG_SIX_REVIEW: "1" }).localReview, false);
  assert.equal(publicationPolicy({ NODE_ENV: "development", SCREENING_ROOM_BIG_SIX_REVIEW: "1", VERCEL_ENV: "preview" }).localReview, false);
  assert.equal(publicationPolicy({ NODE_ENV: "development", SCREENING_ROOM_BIG_SIX_REVIEW: "1" }).localReview, true);
});

test("winner probabilities, scores, unsafe art and unofficial or future payloads fail closed", () => {
  for (const key of ["probability", "winner_mass", "score", "winnerProbabilityHistory"]) {
    const unsafe = structuredClone(fixture);
    unsafe.categories[0].nominees[0][key] = 0.87;
    assert.equal(parseReview(unsafe), null);
  }
  assert.equal(parseReview(fixture, "official"), null);
  const unsafe = structuredClone(fixture);
  unsafe.categories[0].nominees[0].art.poster = "https://image.tmdb.org.evil.invalid/w342/example";
  assert.equal(parseReview(unsafe), null);
  const official = { ...structuredClone(fixture), schema: "big6-website-confirmed-v1", edition: "official",
    season: 2027, academy: "https://www.oscars.org/oscars/ceremonies/2027" };
  official.milestones[0].at = "2027-01-21T13:30:00Z";
  official.milestones[1].at = "2027-03-05T01:00:00Z";
  for (const race of official.categories) race.snapshots[0].at = official.milestones[0].at;
  assert.equal(parseReview(official, "official", Date.parse("2027-01-20T13:30:00Z")), null);
  assert.ok(parseReview(official, "official", Date.parse("2027-01-22T13:30:00Z")));
});

test("official voting-close rankings require eligible dated precursor evidence", () => {
  const sample = { ...structuredClone(fixture), edition: "official" };
  const director = sample.categories.find(race => race.id === "best_director");
  director.snapshots[0].checkpoint = "final_voting_close";
  director.snapshots[0].at = close;
  const recognized = director.nominees[0].recognition;
  const next = () => filterRankings(sample, true).categories.find(race => race.id === "best_director").snapshots.length;
  assert.equal(next(), 0);
  recognized.push({ body: "BAFTA", stage: "winner", at, source: null });
  assert.equal(next(), 0);
  recognized.push({ body: "Directors Guild", stage: "winner", at: "2026-03-06T05:00:00Z", source: null });
  assert.equal(next(), 0);
  recognized.push({ body: "Directors Guild", stage: "winner", at, source: null });
  assert.equal(next(), 1);
});

test("ordinal approvals are unique, package-bound, and specific to category and checkpoint", () => {
  const pin = "a".repeat(64);
  const pair = { category: "best_actress", checkpoint: "nomination_day" };
  const receipt = { schema: "big6-rank-approval-v1", packageSha256: pin, approved: [pair] };
  assert.deepEqual([...parseRankApproval(receipt, pin)], ["best_actress/nomination_day"]);
  assert.equal(parseRankApproval(receipt, "b".repeat(64)), null);
  for (const approved of [[pair, pair], [{ ...pair, category: "best_actor" }],
    [{ ...pair, checkpoint: "precursor_event" }], [{ ...pair, score: 1 }]]) {
    assert.equal(parseRankApproval({ ...receipt, approved }, pin), null);
  }
});

test("all generated local fixtures pass the same contract", { skip: !process.env.BIG_SIX_TEST_FIXTURES }, () => {
  for (const edition of ["historical", "historical-tie", "synthetic"]) {
    const payload = JSON.parse(readFileSync(`${process.env.BIG_SIX_TEST_FIXTURES}/${edition}.json`, "utf8"));
    assert.ok(parseReview(payload));
  }
});
