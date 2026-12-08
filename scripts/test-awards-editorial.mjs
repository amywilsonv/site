import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAwardsDispatch, buildEditorialChanges, buildEditorialStories, buildRankingChanges, displayFilmTitle, filmBackdrop } from "../src/app/(screening-room)/awards-preview/editorial-data.ts";
import { buildHostedPreviewFixture, hostedPreviewFixtureEnabled } from "../src/app/(screening-room)/hosted-preview-fixture.ts";

test("synthetic data is confined to the named Vercel preview branch", () => {
  const env = { VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "release/awards-v3-preview" };
  assert(hostedPreviewFixtureEnabled(env));
  assert(!hostedPreviewFixtureEnabled({ ...env, SCREENING_ROOM_V3_PUBLIC: "1" }));
  assert(!hostedPreviewFixtureEnabled({ ...env, VERCEL_ENV: "production" }));
  assert(!hostedPreviewFixtureEnabled({ ...env, VERCEL_GIT_COMMIT_REF: "main" }));
  assert(!hostedPreviewFixtureEnabled({}));
  const data = buildHostedPreviewFixture();
  assert(data.fixture);
  assert.equal(data.films.length, 30);
  assert(data.films.every(film => film.id.startsWith("fixture:")));
  assert.equal(buildRankingChanges(data, 10).items.length, 2);
});

const globes = {
  source: "Golden Globes", status: "COLLECTED", completeness: "COMPLETE",
  observations: 12, event_date: "2026-12-07", source_url: "https://goldenglobes.com/nominations/2027",
};
const cutoff = "2026-12-07T14:25:17Z";
const change = { body: "Golden Globes" };
const film = {
  id: "tmdb:1483525", title: "Example film", backdrop: "/approved.jpg", admissionChanged: false,
  changes: { new_evidence: [change] },
  events: [{ body: "Golden Globes", kind: "nominee", used: true, available: "2026-12-07T14:20:00Z" }],
};
const baseline = { date: "2026-12-07T01:00:00Z", model: "v3", top: [] };
const current = { id: "current", model: "v3", changes: ["NEW_AWARDS_OR_FESTIVAL_EVIDENCE"] };
const input = {
  cutoff, recordId: "current", previous: baseline.date, history: [baseline, current], activities: [globes],
  films: [film],
};

test("editorial includes only verified, dated announcements available at the cutoff", () => {
  assert.deepEqual(buildEditorialStories({ ...input, activities: [] }), []);
  assert.deepEqual(buildEditorialStories({
    ...input, activities: [{ ...globes, status: "ANNOUNCED_FUTURE" }, { ...globes, event_date: "2026-12-08" },
      { ...globes, completeness: "PARTIAL" }],
  }), []);
  const stories = buildEditorialStories(input);
  assert.equal(stories.length, 1);
  assert.equal(stories[0].href, "#ranking-changes");
  assert.match(stories[0].description, /Example film/);
});

test("a mixed-evidence change uses the announcement story without attributing movements", () => {
  const filmWithCorrection = { ...film, changes: { new_evidence: [change], source_corrections: ["correction"] } };
  const [story] = buildEditorialStories({ ...input, films: [filmWithCorrection] });
  assert.equal(story.href, globes.source_url);
  assert.equal(story.description, "The official list includes 12 motion picture nominations.");
});

test("artwork is restricted to an identity's valid backdrop with no poster fallback", () => {
  assert.match(filmBackdrop(film).url, /\/w1280\/approved.jpg$/);
  assert.equal(filmBackdrop({ ...film, backdrop: null, poster: "/poster.jpg" }), null);
  assert.equal(filmBackdrop({ ...film, backdrop: "https://example.com/unreviewed.jpg" }), null);
  const [story] = buildEditorialStories({ ...input, films: [{ ...film, backdrop: null }] });
  assert.equal(story.artwork, null);
  assert.match(story.description, /Example film/);
});

test("the awards dispatch orders dated announcements, preserves official links and limits photography to the leads", () => {
  const earlier = { ...globes, source: "AFI", event_date: "2026-12-03", source_url: "https://www.afi.com/awards/" };
  const results = buildAwardsDispatch({
    ...input, activities: [
      earlier, globes,
      { ...earlier, source: "Gotham winner", event_date: "2026-12-01" },
      { ...globes, event_date: "2026-12-08" },
      { ...globes, status: "ANNOUNCED_FUTURE" },
    ],
  });
  assert.deepEqual(results.map(row => row.source), ["Golden Globes", "AFI", "Gotham winner"]);
  assert.equal(results[0].href, globes.source_url);
  assert.equal(results[0].artworkTitle, film.title);
  assert.equal(results[1].artwork, null);
  assert.equal(results[2].artwork, null);
});

const rows = (...ids) => ids.map((id, index) => ({ id, title: id, rank: index + 1, previousRank: null }));
const previousDate = "2026-12-06T23:00:00Z";
const generation = "2026-12-07T14:25:23Z";
const comparisonInput = {
  recordId: "new", previous: previousDate, generated: generation, films: rows("A", "E", "B", "C", "F"),
  history: [
    { id: "old", date: previousDate, model: "v2", top: rows("B", "C", "D", "A", "E") },
    { id: "new", date: generation, model: "v3", top: rows("A", "E", "B", "C", "F") },
  ],
};

test("ledger comparison labels boundary changes, keeps unknown current ranks and distinguishes model revisions", () => {
  const changed = buildRankingChanges(comparisonInput, 4);
  assert.equal(changed.date, previousDate);
  assert.equal(changed.modelChanged, true);
  assert.deepEqual(changed.items.map(({ id, kind, before, after }) => [id, kind, before, after]), [
    ["E", "entered", 5, 2], ["D", "departed", 3, null], ["A", "moved", 4, 1],
  ]);
});

test("ledger comparison distinguishes unchanged, incomplete and out-of-order lineups", () => {
  const stable = { ...comparisonInput,
    history: [{ ...comparisonInput.history[0], top: comparisonInput.films }, comparisonInput.history[1]] };
  assert.deepEqual(buildRankingChanges(stable, 4).items, []);
  assert.equal(buildRankingChanges({ ...stable, history: stable.history.slice(1) }, 4), null);
  assert.equal(buildRankingChanges({ ...stable, generated: previousDate }, 4), null);
  assert.equal(buildRankingChanges({ ...stable, films: rows("X", "E", "B", "C") }, 4), null);
  assert.equal(buildRankingChanges({ ...stable, history: [{ ...stable.history[0], top: rows("A", "E") }, stable.history[1]] }, 4), null);
});

test("display title overrides are identity-specific and leave source data untouched", () => {
  const title = { id: "tmdb:1422041", title: "LA BOLA NEGRA" };
  assert.equal(displayFilmTitle(title), "La bola negra");
  assert.equal(title.title, "LA BOLA NEGRA");
  assert.equal(displayFilmTitle({ id: "unverified", title: title.title }), title.title);
});

test("developments surface verified events, eligibility and large contender moves without repeating hero stories", () => {
  const ids = Array.from({ length: 30 }, (_, i) => `film${i + 1}`);
  const films = rows(...ids).map(film => ({ ...film, events: [] }));
  films[10].previousRank = 45;
  films[11].admissionChanged = true;
  films[11].review = true;
  const now = "2026-12-07T14:20:00Z";
  films[12].events.push({ body: "TIFF", category: "Special Presentation", kind: "selection", available: now,
    date: "2026-12-07", source: "https://tiff.net/selection" });
  films[13].events.push({ body: "Cannes", category: "Competition", kind: "selection", available: now,
    date: "2026-05-15", source: "https://festival-cannes.com/selection" });
  films[14].events.push({ body: "NYFF", category: "Main Slate", kind: "selection", available: "2026-12-08T15:00:00Z",
    date: "2026-12-08", source: "https://filmlinc.org/selection" });
  const first = { ...globes, retrieved_at: now };
  const second = { ...first, source: "Gotham winner", source_url: "https://thegotham.org/results" };
  const data = { ...comparisonInput, cutoff, films, activities: [first, second],
    history: [
      { id: "old", date: previousDate, cutoff: previousDate, model: "v3", top: rows(...ids.filter(id => id !== "film11"), "older") },
      { id: "new", date: generation, cutoff, model: "v3", top: films },
    ] };
  const developments = buildEditorialChanges(data, [{ source: "Golden Globes", featuredFilms: [] }]).items;
  assert.deepEqual(developments.map(row => row.id), ["Gotham winner:2026-12-07", "film12", "film13", "film11"]);
  assert.equal(developments[0].href, second.source_url);
  assert.equal(developments[0].date, "2026-12-07");
  assert.equal(developments[3].before, 45);
  assert.equal(developments[3].after, 11);
  assert.equal(developments[3].detail, "Closes in on the top ten");
  assert.equal(developments[3].supporting, "Previously 45th, now 11th");
});

test("editorial ranking favors the lineup boundary and labels changes to the candidate pool separately", () => {
  const ids = Array.from({ length: 30 }, (_, i) => `film${i + 1}`);
  const films = rows(...ids).map(film => ({ ...film, events: [] }));
  films[20].previousRank = 326;
  films[10].previousRank = 19;
  films[16].newlyRanked = true;
  const prior = [...ids];
  [prior[9], prior[10], prior[18]] = [prior[18], prior[9], prior[10]];
  prior[16] = "departed-contender";
  prior[20] = "old-contender";
  const data = { ...comparisonInput, cutoff, films, activities: [], history: [
    { id: "old", date: previousDate, cutoff: previousDate, model: "v3", top: rows(...prior) },
    { id: "new", date: generation, cutoff, model: "v3", top: films, changes: ["CANDIDATE_POPULATION_CHANGED"] },
  ] };
  const result = buildEditorialChanges(data, []);
  assert.equal(result.populationChanged, true);
  assert.equal(result.items.find(item => item.id === "film17").detail, "Joins the ranked candidate pool");
  assert.equal(result.items.find(item => item.id === "film17").supporting, "Now 17th");
  assert.equal(result.items.find(item => item.id === "film17").before, undefined);
  assert.equal(result.items.find(item => item.id === "film10").detail, "Enters the predicted top ten");
  assert.equal(result.items.find(item => item.id === "film10").supporting, "Previously 11th, now 10th");
  assert.equal(result.items.find(item => item.id === "film11").detail, "Closes in on the top ten");
  assert(!result.items.some(item => item.id === "film21"));
});
