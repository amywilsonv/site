import { redirect } from "next/navigation";
import { ScreeningRoomBreadcrumb, ScreeningRoomFrame } from "../../screening-room-frame";
import { catalogFacets, filmHref, filterCatalog, first, libraryCategories, loadCatalog, recommendedCatalog, PAGE_SIZE, tmdbArt, type Query } from "../../catalog";
import { fullRankings } from "../../../../../public/awards-intelligence/screening-room-context.mjs";
import s from "../catalog.module.css";

export const metadata = { title: "Film Library" };
const route = "/screening-room/library";
const fields = ["q", "category", "year", "genre", "festival", "edition", "sort"] as const;

function url(query: Query, page: number) {
  const params = new URLSearchParams();
  for (const key of fields) {
    if (first(query[key])) params.set(key, first(query[key]));
  }
  if (page > 1) params.set("page", String(page));
  return route + (params.size ? "?" + params : "");
}

function Facet({ name, label, options, value, empty = "Any" }: {
  name: string; label: string; options: ReadonlyArray<readonly [string | number, string | number]>;
  value: string; empty?: string;
}) {
  const known = options.some(([key]) => String(key) === value);
  return <label><span id={`filter-${name}-label`}>{label}</span>
    <select name={name} aria-labelledby={`filter-${name}-label`} defaultValue={value}>
      <option value="">{empty}</option>
      {value && !known && <option value={value}>{value}</option>}
      {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  </label>;
}

export default async function Library({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  if (first(query.category) === "awards") redirect(fullRankings);
  const { entries } = await loadCatalog();
  const { results, category } = filterCatalog(recommendedCatalog(entries), query);
  const facets = catalogFacets(entries);
  const pages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(first(query.page), 10) || 1));
  const visible = results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const back = url(query, page);
  const gap = "gap" in category && typeof category.gap === "string" ? category.gap : "";
  return <ScreeningRoomFrame navigation={null} active="discover">
    <div className={s.library}>
      <ScreeningRoomBreadcrumb parent={{ href: "/screening-room/#discoverExploreTitle", label: "Discover" }} current="Film Library" />
      <header className={s.libraryTitle}>
        <h1>Film Library</h1>
        <p>Recent films and festival selections, with a pilot collection of historical Best Picture nominees.</p>
      </header>
      <form action={route} className={s.filters} aria-label="Filter films">
        <label className={s.search}>Search films
          <input name="q" type="search" maxLength={160} placeholder="Film title or alternate title" defaultValue={first(query.q)} />
        </label>
        <Facet name="category" label="Category" options={libraryCategories.filter(c => c.key !== "all").map(c => [c.key, c.label])}
          value={category.key === "all" ? "" : category.key} empty="All films" />
        <Facet name="year" label="Release year" options={facets.years.map(year => [year, year])} value={first(query.year)} empty="All years" />
        <Facet name="genre" label="Genre" options={facets.genres.map(g => [g, g])} value={first(query.genre)} />
        <Facet name="festival" label="Festival" options={facets.festivals} value={first(query.festival)} />
        <Facet name="edition" label="Festival edition" options={facets.editions} value={first(query.edition)} />
        <Facet name="sort" label="Sort" options={[["Title", "Title"], ["Release Date", "Release year (newest first)"]]}
          value={first(query.sort)} empty="Featured order" />
        <div className={s.actions}><button type="submit">Apply filters</button><a href={route}>Clear all</a></div>
      </form>
      <section aria-label="Film results">
        <p className={s.count} role="status">{results.length === 1 ? "1 film" : `${results.length} films`}
          {pages > 1 && ` · Page ${page} of ${pages}`}</p>
        {visible.length ? <ul className={s.grid}>{visible.map(entry => {
          const poster = tmdbArt(entry.poster);
          const section = category.key === "festivals" || first(query.festival) || first(query.edition) ? "#recognition" : "";
          return <li key={entry.id}>
            <a data-catalog-film data-sr-film href={`${filmHref(entry.id)}?${new URLSearchParams({ back })}${section}`}>
              <span className={s.poster}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {poster && <img src={poster} alt="" loading="lazy" width={228} height={342} />}
              </span>
              <strong>{entry.title}</strong>{entry.year && <span>{entry.year}</span>}
            </a>
          </li>;
        })}</ul> : <p className={s.empty}>{gap || "No films match these filters."}</p>}
      </section>
      {pages > 1 && <nav className={s.pagination} aria-label="Library pages">
        {page > 1 && <a href={url(query, page - 1)}>Previous page</a>}
        <span>Page {page} of {pages}</span>
        {page < pages && <a href={url(query, page + 1)}>Next page</a>}
      </nav>}
    </div>
  </ScreeningRoomFrame>;
}
