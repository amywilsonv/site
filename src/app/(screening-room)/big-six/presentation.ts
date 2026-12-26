import type { EditorialStory } from "../awards-preview/editorial-data";
import { categories, checkpoints, type Category, type Nominee, type Race, type Review } from "./contract";

export type FilmCard = { title: string; poster?: string; profile?: string; rank?: number };
export type RankObservation = { at: string; label: string; ranks: Partial<Record<string, number>>; carried?: boolean };
export type Milestone = { at: string; label: string; source?: string | null };
export type Development = EditorialStory & { at: string; category: Category };

export const titleOf = (nominee: Nominee) => nominee.person || nominee.title;
export const dayLabel = (at: string) => new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", timeZone: "America/New_York",
}).format(new Date(at));
export const raceLink = (category: Category) => `/screening-room/awards?category=${category}#race-detail`;

function artwork(nominee: Nominee | undefined, wide: boolean) {
  const url = wide ? nominee?.art.backdrop || nominee?.portraits[0] || nominee?.art.poster
    : nominee?.portraits[0] || nominee?.art.backdrop || nominee?.art.poster;
  return url ? { url, position: "center 43%", mobilePosition: "center 39%" } : null;
}

export function developments(race: Race, until: number): Development[] {
  const seen = new Set<string>();
  return race.nominees.flatMap(nominee => nominee.recognition
    .filter(result => Date.parse(result.at) <= until && result.source)
    .map(result => ({
      id: `${nominee.id}/${result.body}/${result.stage}/${result.at}`, at: result.at, category: race.id,
      headline: titleOf(nominee), description: `${result.body} ${result.stage === "winner" ? "win" : "nomination"}`,
      artwork: artwork(nominee, false), artworkTitle: nominee.title,
      href: nominee.profile || raceLink(race.id), linkLabel: nominee.profile ? "View film" : `Explore ${categories[race.id]}`,
    })))
    .sort((a, b) => Number(b.description.endsWith(" win")) - Number(a.description.endsWith(" win"))
      || Date.parse(b.at) - Date.parse(a.at))
    .filter(story => {
      const key = `${story.headline}/${story.description}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function calendar(race: Race, data: Review): Milestone[] {
  const items: Milestone[] = [...data.milestones, ...(race.events ?? []).filter(event => event.source)];
  return items.filter((event, i) => items.findIndex(other => other.at === event.at && other.label === event.label) === i)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

export function editorialDesk(data: Review, until: number, demonstration: boolean,
  openingStories: EditorialStory[], evaluationHref: string) {
  const byRace = data.categories.map(race => developments(race, until));
  const strongest = byRace.flatMap(items => items.slice(0, 1)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const distinct = strongest.filter((item, i) => strongest.findIndex(event =>
    event.headline === item.headline && event.description === item.description) === i);
  const picture = data.categories.find(race => race.id === "best_picture");
  const nomination = data.milestones.find(item => item.checkpoint === "nomination_day");
  const latestPicture = picture?.snapshots.filter(item => Date.parse(item.at) <= until).at(-1);
  const leader = latestPicture && picture?.nominees.find(n => latestPicture.ranks[n.id] === 1);
  const surprise = picture?.nominees.find(n => data.evaluation?.unexpected.includes(n.title));
  const mark = demonstration ? "Demonstration · " : "";
  const stories: EditorialStory[] = [];
  // Academy winners are shown only when the approved evidence names an Academy
  // winner and provides an Academy source. A calendar date alone proves nothing.
  for (const result of distinct.filter(story => {
    const race = data.categories.find(item => item.id === story.category);
    return race?.nominees.some(n => titleOf(n) === story.headline && n.recognition.some(row =>
      row.at === story.at && row.stage === "winner" && /^(Academy Awards|Oscars)$/.test(row.body)
      && !!row.source && /^https:\/\/(?:www|press)\.oscars\.org\//.test(row.source)));
  }).slice(0, 2)) {
    stories.push({ ...result, headline: `${result.headline} wins ${categories[result.category]}.`,
      description: `${mark}Academy Awards · ${dayLabel(result.at)}` });
  }
  if (latestPicture && leader && latestPicture.checkpoint === "final_voting_close") {
    const leads = picture!.nominees.filter(n => latestPicture.ranks[n.id] === 1);
    stories.push({ id: "close", headline: leads.length > 1 ? "A tie at voting close." : `${leader.title} leads at voting close.`,
      description: `${mark}${leads.length > 1 ? leads.map(n => n.title).join(" and ") + " share first place in the approved order." : "The final Best Picture ranking is recorded."}`,
      href: raceLink("best_picture"), linkLabel: "Explore Best Picture", artwork: artwork(leader, true), artworkTitle: leader.title });
  }
  for (const result of distinct.filter(story => story.description.endsWith(" win")).slice(0, 2)) {
    if (stories.some(story => story.id === result.id)) continue;
    const body = result.description.replace(/ win$/, "");
    const nominee = data.categories.find(race => race.id === result.category)?.nominees.find(n => titleOf(n) === result.headline);
    stories.push({ ...result, headline: `${result.headline} wins at ${body === "BAFTA" ? body : `the ${body}`}.`,
      artwork: artwork(nominee, true),
      description: `${mark}${categories[result.category]} · ${dayLabel(result.at)}` });
  }
  const changed = data.categories.flatMap(race => {
    const [first, last] = race.snapshots.filter(snap => Date.parse(snap.at) <= until);
    if (!first || !last) return [];
    return race.nominees.filter(n => last.ranks[n.id] <= 3 && first.ranks[n.id] - last.ranks[n.id] >= 2)
      .map(n => ({ id: `move/${n.id}`, headline: `${titleOf(n)} moves to No. ${last.ranks[n.id]}.`,
        description: `${mark}${categories[race.id]} · Previously No. ${first.ranks[n.id]} at nominations.`,
        artwork: artwork(n, true), artworkTitle: n.title, href: raceLink(race.id), linkLabel: "Explore the race" }));
  });
  stories.push(...changed.slice(0, 1));
  if (nomination && Date.parse(nomination.at) <= until) {
    const evaluation = data.evaluation;
    stories.push({ id: "nomination", headline: evaluation ? `${evaluation.correct.length} of ${evaluation.forecast.length} predicted films make the slate.`
      : "The Best Picture nominees are in.",
      description: `${mark}${surprise ? `${surprise.title} joins the slate outside the forecast’s top picks.` : "Explore the nominees and the Best Picture nomination forecast."}`,
      href: evaluation ? evaluationHref : raceLink("best_picture"), linkLabel: evaluation ? "See how we did" : "Explore Best Picture", artwork: artwork(surprise || leader || picture?.nominees[0], true),
      artworkTitle: (surprise || leader || picture?.nominees[0])?.title });
  }
  const selected = new Set(stories.map(story => story.id));
  return { stories: (stories.length ? stories : openingStories).slice(0, 5),
    changes: [...distinct.filter(story => !selected.has(story.id)), ...distinct.filter(story => selected.has(story.id))].slice(0, 4) };
}

export const observations = (race: Race): RankObservation[] => race.snapshots.map(item => ({
  at: item.at, label: checkpoints[item.checkpoint], ranks: item.ranks,
}));
