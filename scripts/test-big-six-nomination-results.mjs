import assert from "node:assert/strict";
import { test } from "node:test";
import { nominationResultsHref, predictionLabel, projectNominationResults }
  from "../src/app/(screening-room)/big-six/nomination-results.ts";

const nominated = [
  { id: "one", title: "One", art: { poster: "/original.jpg" } },
  { id: "two", title: "An Unexpected Film With a Very Long Title", art: {} },
  { id: "three", title: "Three", art: {} },
];

test("projects the actual slate once with sealed ranks and distinct not-scored and missed cases", () => {
  const rows = projectNominationResults(nominated, {
    correct: ["One"], unexpected: [nominated[1].title, "Three"], missed: ["Miss A", "Miss B"],
  }, [
    { title: "One", rank: 5 },
    { title: nominated[1].title, rank: 18 },
    { title: "Three", rank: 0 },
    { title: "Miss A", rank: 8 },
    { title: "Miss B", rank: 9 },
  ]);
  assert.equal(rows.correctCount, 1);
  assert.deepEqual(rows.nominees.map(({ id, correct, rank }) => [id, correct, rank]), [
    ["one", true, 5], ["two", false, 18], ["three", false, 0],
  ]);
  assert.equal(rows.nominees[0].poster, "/original.jpg");
  assert.equal(rows.nominees[1].poster, undefined);
  assert.deepEqual(rows.missed.map(({ title, rank }) => [title, rank]), [["Miss A", 8], ["Miss B", 9]]);
  assert.equal(predictionLabel(18), "Originally predicted #18 · Outside our top 10");
  assert.equal(predictionLabel(5), "Originally predicted #5");
  assert.match(predictionLabel(0), /Never scored/);
  assert.match(predictionLabel(undefined), /unavailable/);
});

test("handles a perfect result without fabricating any misses or ranks", () => {
  const rows = projectNominationResults(nominated, { correct: nominated.map(nominee => nominee.title), missed: [] }, []);
  assert.equal(rows.correctCount, nominated.length);
  assert.equal(rows.missed.length, 0);
  assert.ok(rows.nominees.every(nominee => nominee.rank === undefined));
});

test("the evaluation link selects Best Picture and preserves an eligible checkpoint", () => {
  assert.equal(nominationResultsHref("nomination_day", "nomination"),
    "?category=best_picture&checkpoint=nomination_day&demoDay=nomination#nomination-results");
  assert.equal(nominationResultsHref("future", "invalid"), "?category=best_picture#nomination-results");
});
