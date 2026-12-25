export const editorialPolicy = {
  spotlightProfileId: "",
  spotlightOrder: ["essential", "new-releases", "coming_soon", "festivals"],
  recentDays: 90,
  upcomingDays: 60,
  carouselLimit: 12,
};

export const categories = [
  { key: "essential", label: "Essential Viewing",
    description: "Recent films worth making time for.",
    gap: "No films meet the current recommendation criteria." },
  { key: "new-releases", label: "New Releases", description: "What’s new in cinema." },
  { key: "awards", label: "Oscar Watchlist", description: "The films leading this year’s Best Picture race.",
    gap: "There is no published Best Picture forecast for this edition." },
  { key: "critics", label: "Critics’ Favorites", description: "Films earning recognition from critics.",
    gap: "No films have enough independently verified critical recognition in this edition." },
  { key: "audience", label: "Audience Favorites", description: "This selection requires recent, consistently sourced audience ratings.",
    gap: "Recent, consistently sourced audience ratings are not available in this edition." },
  { key: "indies", label: "Under the Radar", description: "Little discoveries worth seeking out.",
    gap: "There are no current editorial picks in this edition." },
  { key: "coming_soon", label: "Coming Soon", description: "Something to look forward to." },
  { key: "festivals", label: "Festival Circuit", description: "Discover films making their way through the world’s film festivals." },
];

const day = 86_400_000;
const shortDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const festivalSources = new Map([
  ["www.festival-cannes.com", "Cannes"],
  ["www.labiennale.org", "Venice"],
  ["festival.sundance.org", "Sundance"],
  ["d2wsrejhnxatgp.cloudfront.net", "Sundance"],
  ["www.tiff.net", "TIFF"],
  ["www.filmlinc.org", "New York Film Festival"],
  ["www.telluridefilmfestival.org", "Telluride"],
]);

function timestamp(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || "") ? Date.parse(value) : NaN;
}

function festivalEvidence(item, asOf) {
  const edition = new Date(asOf).getUTCFullYear();
  const records = (item.detail.festival_history || []).flatMap((record) => {
    const year = Number(record.festival_year || record.edition_year);
    const update = timestamp(record.last_updated?.slice(0, 10));
    if (!record.source_url || !year || year > edition || update > asOf
        || !record.section || record.verified === false) return [];
    try {
      const url = new URL(record.source_url);
      const festival = festivalSources.get(url.hostname);
      if (url.protocol !== "https:" || !festival || !record.festival_name?.includes(festival)) return [];
      return [{ year, festival, section: record.section, url: url.href }];
    } catch {
      return [];
    }
  });
  const entry = records.find((record) => /competition|un certain regard|orizzonti/i.test(record.section)
    && !/out of competition/i.test(record.section)) || records[0];
  if (!entry) return null;
  return {
    text: `${entry.festival} ${entry.year} official selection · ${entry.section}`,
    url: entry.url,
    year: entry.year,
  };
}

export function buildEditorialEdition(payload, asOfDate, policy = editorialPolicy) {
  const asOf = timestamp(asOfDate);
  const season = new Date(asOf).getUTCFullYear();
  const majorIds = new Set(payload.views.big_releases.all_items.map((item) => item.tile.profile_id));
  const rows = payload.views.all.all_items.map((item) => {
    const date = item.tile.release_date;
    const days = (asOf - timestamp(date)) / day;
    const theatrical = /^In theaters\s/i.test(item.tile.release_display || "");
    const release = theatrical && Number.isFinite(days)
      ? { text: `Theatrical date on record · ${shortDate.format(timestamp(date))}` }
      : null;
    const festival = festivalEvidence(item, asOf);
    return {
      item, days, release, festival, season: Number(date?.slice(0, 4)) || festival?.year,
      major: majorIds.has(item.tile.profile_id),
    };
  }).sort((a, b) => a.item.tile.title.localeCompare(b.item.tile.title));

  const collections = Object.fromEntries(categories.map(({ key }) => [key, []]));
  const spotlightCandidates = [];
  for (const row of rows) {
    const { days, release, festival } = row;
    if (release && days >= 0 && days <= policy.recentDays) collections["new-releases"].push({ ...row, reason: release });
    if (release && days >= 0 && days <= policy.recentDays && festival && row.season === season) {
      spotlightCandidates.push({ ...row, reason: festival });
    }
    if (festival) collections.festivals.push({ ...row, reason: festival });
    if (release && days < 0 && days >= -policy.upcomingDays) collections.coming_soon.push({ ...row, reason: release });
  }
  spotlightCandidates.sort((a, b) => a.days - b.days);
  collections["new-releases"].sort((a, b) => a.days - b.days);
  collections.coming_soon.sort((a, b) => b.days - a.days);
  collections.festivals.sort((a, b) => b.festival.year - a.festival.year);
  const homepage = Object.fromEntries(Object.entries(collections).map(([key, collection]) => [
    key,
    collection.filter((row) => row.season === season
      && (key !== "festivals" || row.festival.year === season)),
  ]));
  const candidates = policy.spotlightOrder.flatMap((key) =>
    (key === "essential" ? spotlightCandidates : homepage[key] || []).filter((row) => key !== "coming_soon" || row.major));
  const override = [...spotlightCandidates, ...["new-releases", "coming_soon", "festivals"].flatMap((key) => homepage[key])]
    .find((row) => row.item.tile.profile_id === policy.spotlightProfileId);
  const spotlight = override || candidates[0];
  return { collections, homepage, spotlight, season };
}
