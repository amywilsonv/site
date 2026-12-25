export const pictureNominationSlots = 10;

const formatter = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York",
});

export const shortUpdate = (value) => formatter.format(new Date(value)).replace(" at ", ", ") + " ET";

/** @template T @param {T[]} films */
export function bestPictureLeaders(films) {
  return films.slice(0, pictureNominationSlots);
}
