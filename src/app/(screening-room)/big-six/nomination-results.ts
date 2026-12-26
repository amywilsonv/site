import type { Evaluation, Nominee } from "./contract";
import type { FilmCard } from "./presentation";

export function projectNominationResults(slate: Nominee[], evaluation: Evaluation, cards: FilmCard[]) {
  const titleKey = (title: string) => title.normalize("NFKC").trim();
  const byTitle = new Map(cards.map(card => [titleKey(card.title), card]));
  const correctlyPredicted = new Set(evaluation.correct.map(titleKey));
  const nominees = slate.map(nominee => {
    const card = byTitle.get(titleKey(nominee.title));
    return {
      id: nominee.id, title: nominee.title, poster: card?.poster ?? nominee.art.poster,
      profile: card?.profile ?? nominee.profile, rank: card?.rank,
      correct: correctlyPredicted.has(titleKey(nominee.title)),
    };
  });
  const missed = evaluation.missed.map(title => {
    const card = byTitle.get(titleKey(title));
    return { title, poster: card?.poster, profile: card?.profile, rank: card?.rank };
  });
  return { nominees, missed, correctCount: nominees.filter(nominee => nominee.correct).length };
}

export function predictionLabel(rank?: number) {
  if (rank === 0) return "Never scored";
  if (rank === undefined) return "Original prediction rank unavailable";
  return rank > 10 ? `Originally predicted #${rank} · Outside our top 10` : `Originally predicted #${rank}`;
}

export function nominationResultsHref(checkpoint?: string, demoDay?: string) {
  const query = new URLSearchParams({ category: "best_picture" });
  if (checkpoint === "nomination_day" || checkpoint === "final_voting_close") query.set("checkpoint", checkpoint);
  if (demoDay === "nomination") query.set("demoDay", demoDay);
  return `?${query}#nomination-results`;
}
