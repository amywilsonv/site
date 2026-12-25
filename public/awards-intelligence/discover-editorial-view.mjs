import { categories, editorialPolicy } from "./discover-editorial.mjs";
import { fullRankings } from "./screening-room-context.mjs";

const escape = (value) => String(value).replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

const backdrop = (item) => item?.detail.backdrop_url || item?.tile.backdrop_url;
const spotlightCategories = [
  { key: "highlights", label: "Highlights", description: "Films worth paying attention to right now.",
    gap: "New highlights will appear as film news and releases are verified." },
  ...["new-releases", "critics", "indies", "coming_soon", "awards"]
    .map(key => categories.find(category => category.key === key)),
];

const libraryUrl = (category) => category === "awards" ? fullRankings
  : category === "highlights" ? "/screening-room/library"
  : `/screening-room/library?${new URLSearchParams({ category })}`;

function artwork(item, poster = false, priority = false) {
  const url = poster ? item?.tile.poster_url || item?.detail.poster_url : backdrop(item);
  if (!url) return "";
  const size = poster ? "w342" : priority ? "w1280" : "w780";
  return `<img src="${escape(url.replace("/t/p/original/", `/t/p/${size}/`))}" alt="" decoding="async"
    ${priority ? 'fetchpriority="high"' : poster ? 'loading="lazy"' : ""}>`;
}

function linkedCopy({ text, url }) {
  return url ? `<a href="${escape(url)}">${escape(text)}</a>` : escape(text);
}

function editorialArtwork({ still, poster }) {
  return `<span class="discover-still">${still ? `<img src="${escape(still)}" alt="" decoding="async">` : ""}
    ${poster ? `<img class="discover-still-fallback" src="${escape(poster)}" alt="" decoding="async" loading="lazy">` : ""}
  </span>`;
}

function recommendationCard(entry, editorial) {
  const { title, href, art, rank, reason, viewingContext } = entry;
  const copy = (reason.citations?.length ? reason.citations : [reason]).map(linkedCopy).join(" ");
  return `<li>
    <a class="discover-film" href="${escape(href)}" data-sr-film
      aria-label="${escape(rank ? `Rank ${rank}, ${title}${reason.text ? `, ${reason.text}` : ""}` : title)}">
      ${editorial ? editorialArtwork(entry) : `<span class="discover-poster">${art}</span>`}
      <strong>${rank ? `<span class="discover-rank"><span class="sr-only">Rank </span>${rank}</span>` : ""}${escape(title)}</strong>
    </a>
    ${reason.text || viewingContext ? `<div class="discover-card-copy">
      ${reason.text ? `<p>${copy}</p>` : ""}
      ${viewingContext ? `<p class="discover-viewing-context">${linkedCopy(viewingContext)}</p>` : ""}
    </div>` : ""}
  </li>`;
}

function handleArtworkErrors(root) {
  root.querySelectorAll("img").forEach((img) => {
    if (img.complete && img.currentSrc && !img.naturalWidth) img.hidden = true;
    img.addEventListener("error", () => { img.hidden = true; }, { once: true });
  });
}

function collage({ homepage }, lead) {
  const used = new Set([lead?.legacyId]);
  const spotlightSource = lead?.reason.url;
  const features = [
    ["new-releases", "New Releases", "release"],
    ["festivals", "Festival Circuit", "festival"],
    ["coming_soon", "Coming Soon", "upcoming"],
  ].map(([key, label, slot]) => {
    const photos = homepage[key].filter(({ item }) => backdrop(item) && !used.has(item.tile.profile_id));
    const row = (slot === "upcoming" && photos.find(({ major }) => major))
      || (slot === "festival" && photos.find(({ release, days, festival }) =>
        release && days >= 0 && festival.url !== spotlightSource))
      || photos[0];
    if (row) used.add(row.item.tile.profile_id);
    return `<a class="discover-tile discover-${slot}" href="${escape(slot === "festival" ? "#festival-circuit" : `?explore=${key}#discover-spotlight`)}" aria-label="${escape(label)}"${slot === "festival" ? "" : ` data-spotlight-link="${key}"`}>
      <span class="discover-tile-motion">
        ${artwork(row?.item)}
        <span class="discover-caption"><strong>${escape(label)}</strong></span>
      </span>
    </a>`;
  });
  return `<section class="discover-collage" aria-labelledby="discoverTitle">
    <h1 id="discoverTitle">Discover</h1>
    <div class="discover-backing discover-sage" aria-hidden="true"></div>
    <div class="discover-backing discover-clay" aria-hidden="true"></div>
    ${lead ? `<a class="discover-tile discover-spotlight" href="${escape(`${lead.href}?${new URLSearchParams({ back: "/screening-room/" })}`)}" data-sr-film>
      <span class="discover-tile-motion">
        ${artwork({ detail: { backdrop_url: lead.backdrop } }, false, true)}
        ${lead.poster ? `<img class="discover-lead-fallback" src="${escape(lead.poster)}" alt="" decoding="async">` : ""}
        <span class="discover-caption">
          <strong>${escape(lead.title)}</strong>
          <span class="discover-reason">${escape(lead.reason.text)}</span>
        </span>
      </span>
    </a>` : '<p class="discover-spotlight discover-no-spotlight">The next spotlight is awaiting verified film information.</p>'}
    ${features.join("")}
  </section>`;
}

export function mountDiscover(root, edition, { initialCategory = "highlights", onCategory, watchlist, recommendations }) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const picks = (key) => recommendations?.categories[key] || [];
  const visible = spotlightCategories.filter(({ key }) => {
    if (key === "awards") return Boolean(watchlist?.films.length);
    return true;
  });
  if (!visible.some(({ key }) => key === initialCategory)) initialCategory = visible[0]?.key;
  let carouselLayout;
  root.innerHTML = `${collage(edition, picks("highlights")[0])}${visible.length ? `
    <section id="discover-spotlight" class="discover-explore" aria-labelledby="discoverExploreTitle">
      <header class="discover-explore-header">
        <h2 id="discoverExploreTitle">In the Spotlight</h2>
        <a class="discover-more" href="${escape(libraryUrl(initialCategory))}">Explore More</a>
      </header>
      <div class="discover-categories" role="group" aria-label="Spotlight categories" aria-describedby="discoverSelection">
        ${visible.map(({ key, label }) =>
          `<button type="button" data-category="${key}" aria-controls="discoverCarousel">${escape(label)}</button>`).join("")}
      </div>
      <p class="discover-selection" id="discoverSelection"></p>
      <p class="sr-only" role="status" id="discoverCarouselStatus"></p>
      <div id="discoverCarousel"></div>
    </section>` : ""}`;
  handleArtworkErrors(root);
  const carousel = root.querySelector("#discoverCarousel");
  const buttons = [...root.querySelectorAll("[data-category]")];
  const exploreMore = root.querySelector(".discover-more");
  if (!initialCategory) return () => {};
  for (const link of root.querySelectorAll("[data-spotlight-link]")) {
    link.addEventListener("click", event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const key = link.dataset.spotlightLink;
      onCategory(key, "#discover-spotlight");
      renderCarousel(key);
      buttons.find(button => button.dataset.category === key)?.focus({ preventScroll: true });
      root.querySelector("#discover-spotlight").scrollIntoView({ behavior: reduce.matches ? "instant" : "smooth" });
    });
  }
  for (const button of buttons) {
    button.addEventListener("click", () => {
      onCategory(button.dataset.category);
      renderCarousel(button.dataset.category);
    });
  }
  renderCarousel(initialCategory);
  return () => {
    carouselLayout?.disconnect();
  };

  function renderCarousel(key) {
    carouselLayout?.disconnect();
    const { label, gap, description } = spotlightCategories.find((category) => category.key === key);
    const isWatchlist = key === "awards";
    const isHighlights = key === "highlights";
    const back = `/screening-room/?explore=${key}#discoverExploreTitle`;
    const fromRecommendations = picks(key).map(film => ({
      title: film.title, href: `${film.href}?${new URLSearchParams({ back })}`,
      art: film.poster ? artwork({ tile: { poster_url: film.poster } }, true) : "",
      poster: film.poster, still: film.backdrop, reason: film.reason, viewingContext: film.viewingContext,
    }));
    const entries = isWatchlist ? (watchlist?.films || []).map((film) => ({
      title: film.title,
      href: `/screening-room/awards?${new URLSearchParams({ film: film.id, back })}`,
      art: /^\/[a-zA-Z0-9._-]+$/.test(film.poster || "")
        ? artwork({ tile: { poster_url: `https://image.tmdb.org/t/p/w342${film.poster}` } }, true)
        : "",
      rank: film.rank,
      reason: { text: film.review ? "Eligibility under review" : "" },
    })) : fromRecommendations.slice(0, editorialPolicy.carouselLimit);
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.category === key));
    exploreMore.href = libraryUrl(key);
    exploreMore.hidden = isWatchlist && !watchlist;
    exploreMore.textContent = isHighlights ? "Film Library" : "Explore More";
    root.querySelector("#discoverSelection").innerHTML = escape(description) + (isWatchlist && watchlist
      ? ` <span class="discover-forecast-date">Updated <time datetime="${escape(watchlist.generated)}">${escape(watchlist.updated)}</time>.</span>`
      : "");
    root.querySelector("#discoverCarouselStatus").textContent = `${label}, ${entries.length} films. ${description}`;
    const editorial = entries.length > 0 && (isHighlights || entries.length < 4) && !isWatchlist;
    const layout = isHighlights && entries.length > 3 ? "discover-highlights" : `discover-editorial-${entries.length}`;
    carousel.innerHTML = entries.length ? `
      <div class="discover-carousel-controls" aria-label="Carousel controls" hidden>
        <button type="button" aria-label="Previous films" aria-controls="discoverFilmStrip">‹</button>
        <button type="button" aria-label="Next films" aria-controls="discoverFilmStrip">›</button>
      </div>
      <ul class="discover-film-strip${editorial ? ` discover-editorial-strip ${layout}` : ""}" id="discoverFilmStrip" aria-label="${escape(label)}">
        ${entries.map(entry => recommendationCard(entry, editorial)).join("")}
      </ul>` : `<p class="discover-category-empty">${escape(gap || "No films meet the criteria in this edition.")}</p>`;
    handleArtworkErrors(carousel);
    const strip = carousel.querySelector(".discover-film-strip");
    if (!strip) return;
    const [previous, next] = carousel.querySelectorAll("button");
    const controls = carousel.querySelector(".discover-carousel-controls");
    const sync = () => {
      const max = strip.scrollWidth - strip.clientWidth;
      controls.hidden = max <= 1;
      previous.setAttribute("aria-disabled", String(strip.scrollLeft <= 1));
      next.setAttribute("aria-disabled", String(strip.scrollLeft >= max - 1));
    };
    carouselLayout = new ResizeObserver(sync);
    carouselLayout.observe(strip);
    strip.addEventListener("scroll", sync, { passive: true });
    sync();
    const move = (direction) => strip.scrollBy({
      left: direction * strip.clientWidth * .86,
      behavior: reduce.matches ? "instant" : "smooth",
    });
    previous.addEventListener("click", () => { if (previous.getAttribute("aria-disabled") === "false") move(-1); });
    next.addEventListener("click", () => { if (next.getAttribute("aria-disabled") === "false") move(1); });
  }
}
