import type { PreviewData } from "./awards-preview/preview";

export const fixtureArtwork = "/screening-room-preview-fixture.svg";

export function hostedPreviewFixtureEnabled(env = process.env) {
  return env.VERCEL_ENV === "preview" && env.VERCEL_GIT_COMMIT_REF === "release/awards-v3-preview"
    && env.SCREENING_ROOM_V3_PUBLIC !== "1";
}

export function buildHostedPreviewFixture(): PreviewData {
  const previous = "2026-11-01T17:00:00Z";
  const generated = "2026-11-03T17:00:00Z";
  const cutoff = "2026-11-03T16:30:00Z";
  const recordId = "fixture-current";
  const priorId = "fixture-previous";
  const model = "fixture-only";
  const films: PreviewData["films"] = Array.from({ length: 30 }, (_, index) => {
    const rank = index + 1;
    const id = `fixture:${rank}`;
    const previousRank = rank === 8 ? 12 : rank === 12 ? 8 : rank;
    return {
      id, rank, previousRank, title: `Demo Film ${String(rank).padStart(2, "0")}`,
      poster: fixtureArtwork, backdrop: fixtureArtwork, year: "2026", runtime: 105,
      directors: ["Demo director"], overview: "Illustrative film profile for the hosted website preview.",
      review: rank === 9, newlyRanked: false, admissionChanged: false,
      events: rank === 1 ? [{ body: "Demo Festival", category: "Demo selection", kind: "selection",
        date: "2026-11-02", available: "2026-11-02T18:00:00Z", used: false, source: null }] : [],
      history: [[priorId, previousRank], [recordId, rank]], changes: {}, effects: {}, drivers: {},
    };
  });
  const top = (earlier: boolean) => films.map(film => ({
    id: film.id, title: film.title, rank: earlier ? film.previousRank! : film.rank,
  })).sort((a, b) => a.rank - b.rank);
  return {
    fixture: true, contract: "screening-room-awards-preview-v1", status: "SYNTHETIC_PREVIEW_FIXTURE",
    recordId, model, season: 2026, stage: "pre_nomination", cutoff, generated, collected: generated, previous, films,
    history: [
      { id: priorId, date: previous, cutoff: previous, model, top: top(true), changes: [] },
      { id: recordId, date: generated, cutoff, model, top: top(false), changes: [] },
    ],
    activities: [
      { source: "Demo Festival", status: "COLLECTED", event_date: "2026-11-02", observations: 1, scope: "Illustrative festival selection" },
      { source: "Demo Film Programme", status: "COLLECTED", event_date: "2026-11-01", observations: 1, scope: "Illustrative film programme" },
      { source: "Demo Jury", status: "COLLECTED", event_date: "2026-10-30", observations: 1, scope: "Illustrative jury announcement" },
      { source: "Demo Guild", status: "ANNOUNCED_FUTURE", event_date: "2026-12-01" },
    ],
    editorialStories: ["A sample festival story", "A sample awards update"].map((headline, index) => ({
      id: `fixture-story-${index}`, headline, description: "Synthetic copy and artwork for testing the editorial carousel.",
      href: "#ranking-changes", linkLabel: "View sample changes", artworkTitle: "Illustration",
      artwork: { url: fixtureArtwork, illustration: true, position: index ? "center 80%" : "center 26%", mobilePosition: "center" },
    })),
    metrics: {},
  };
}
