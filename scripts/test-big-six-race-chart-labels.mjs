import assert from "node:assert/strict";
import { test } from "node:test";
import { forecastDateTicks, latestRankMovement, milestoneName }
  from "../src/app/(screening-room)/big-six/race-chart-labels.ts";

test("calendar ticks include useful intermediate dates without duplicating endpoints", () => {
  const start = "2027-01-21T13:30:00Z";
  const end = "2027-03-04T22:00:00Z";
  const ticks = forecastDateTicks(start, end, false);
  assert.equal(ticks.length, 5);
  assert.equal(ticks[0], start);
  assert.equal(ticks.at(-1), end);
  assert.deepEqual(ticks.map(Date.parse), ticks.map(Date.parse).sort((a, b) => a - b));
  assert.equal(forecastDateTicks(start, end, true).length, 3);
  assert.deepEqual(forecastDateTicks(start, "2027-01-22T13:30:00Z", false), [start, "2027-01-22T13:30:00Z"]);
});

test("recognizable awards names do not rewrite unknown milestones", () => {
  assert.equal(milestoneName("Producers Guild Awards"), "PGA");
  assert.equal(milestoneName("BAFTA Film Awards"), "BAFTA");
  assert.equal(milestoneName("Academy voting close"), "Academy voting close");
});

test("reports movement only across genuine shared forecast ranks", () => {
  const first = { at: "2027-01-21T13:30:00Z", ranks: { a: 3, b: 1, c: 2 } };
  const carried = { at: "2027-02-09T12:00:00Z", ranks: first.ranks, carried: true };
  const last = { at: "2027-03-04T22:00:00Z", ranks: { a: 1, b: 1, d: 3 } };
  assert.deepEqual(latestRankMovement([first, carried]), []);
  assert.deepEqual(latestRankMovement([first, carried, last]),
    [{ id: "a", before: 3, rank: 1, at: first.at }]);
});
