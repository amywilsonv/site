import assert from "node:assert/strict";
import { test } from "node:test";
import {
  academyCeremonyUrl, officialNomineesModeEnabled, parseOfficialNominees,
} from "../src/app/(screening-room)/official-nominees.ts";

// Synthetic titles exercise the contract only. The site has no results file.
const fixture = {
  contract: "screening-room-official-nominees-v1", season: 2026, category: "Best Picture",
  status: "ACADEMY_CONFIRMED", announcedAt: "2027-01-21T15:00:00Z", announcementUrl: academyCeremonyUrl,
  titles: Array.from({ length: 10 }, (_, index) => `Fixture ${String.fromCharCode(74 - index)}`),
};
const after = Date.parse("2027-01-21T16:00:00Z");

test("the existing V3 permission and the handoff switch are both required", () => {
  const publicGate = { SCREENING_ROOM_V3_PUBLIC: "1" };
  const handoff = { SCREENING_ROOM_V3_OFFICIAL_NOMINEES: "1" };
  assert.equal(officialNomineesModeEnabled({}), false);
  assert.equal(officialNomineesModeEnabled(publicGate), false);
  assert.equal(officialNomineesModeEnabled(handoff), false);
  assert.equal(officialNomineesModeEnabled({ ...publicGate, ...handoff }), true);
});

test("a complete Academy announcement produces an alphabetical list with no predictions", () => {
  const result = parseOfficialNominees(fixture, after);
  assert.deepEqual(result, { titles: [...fixture.titles].reverse(), announcementUrl: academyCeremonyUrl, announcedAt: fixture.announcedAt });
  assert.equal(fixture.titles[0], "Fixture J");
});

test("missing, partial, duplicate, premature or unofficial data stays pending", () => {
  assert.equal(parseOfficialNominees(null, after), null);
  assert.equal(parseOfficialNominees(fixture, Date.parse("2027-01-21T14:59:59Z")), null);
  for (const invalid of [
    { season: 2025 },
    { category: "Best Director" },
    { announcedAt: "2027-01-21" },
    { announcedAt: "2027-01-21T04:59:59Z" },
    { announcementUrl: "https://www.oscars.org.example.com/oscars/ceremonies/2027" },
    { announcementUrl: "https://www.oscars.org/oscars/ceremonies/2026" },
    { titles: fixture.titles.slice(1) },
    { titles: [...fixture.titles.slice(0, 9), " fixture J "] },
  ]) assert.equal(parseOfficialNominees({ ...fixture, ...invalid }, after), null);
});
