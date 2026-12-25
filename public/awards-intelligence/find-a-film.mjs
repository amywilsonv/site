import { alternateFilmStep, dimensions, eras, findFilms, featureFilm, moods, presentFilmGroup, readChoices, runtimes } from "./find-a-film-policy.mjs";

const headings = { mood:"Mood", runtime:"Runtime", era:"Era" };
const unrestricted = { mood:"Any mood", runtime:"Any length", era:"Any era" };
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;",
})[char]);

function preference(key, options) {
  return `<label class="find-field find-field-${key}">
    <span>${headings[key]}</span>
    <select name="${key}">
      <option value="">${unrestricted[key]}</option>
      ${options.map(([value,label]) => `<option value="${escape(value)}">${escape(label)}</option>`).join("")}
    </select>
  </label>`;
}

function artwork(film) {
  const still = film.backdrop ? `<img src="${escape(film.backdrop)}" alt="" width="780" height="439" decoding="async">` : "";
  const poster = film.poster ? `<img class="find-poster-fallback" src="${escape(film.poster)}" alt="" width="342" height="513" decoding="async">` : "";
  return still + poster;
}

const icon = (name) => {
  const paths = {
    reset: '<path d="M3 4.5v4h4M3.3 8.5a5 5 0 1 1 .4 4.2"/>',
    shuffle: '<path d="M2 4h2.5c3 0 4 8 7 8H14m-2-2 2 2-2 2M2 12h2.5c.8 0 1.5-.6 2.1-1.4M9.4 5.4c.6-.8 1.3-1.4 2.1-1.4H14m-2-2 2 2-2 2"/>',
    refresh: '<path d="M3 6a5 5 0 0 1 8.3-2.4L13 5m0-3v3h-3m3 5a5 5 0 0 1-8.3 2.4L3 11m0 3v-3h3"/>',
  };
  return `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.35"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[name]}</svg>`;
};

function resultCard(film, mood, back, lead) {
  const href = `${film.href}?${new URLSearchParams({ back })}`;
  const reason = lead ? film.moods[mood] || Object.values(film.moods)[0] : "";
  const descriptors = moods.filter(([key]) => Object.hasOwn(film.moods, key))
    .sort(([a],[b]) => Number(b === mood) - Number(a === mood))
    .slice(0, 2).map(([, label]) => label).join(" · ");
  const facts = [film.year, film.runtime && `${film.runtime} min`].filter(Boolean).join(" · ");
  return `<a href="${escape(href)}" data-sr-film>
    <span class="find-art">${artwork(film)}</span>
    <span class="find-card-copy">
      <strong>${escape(film.title)}</strong>
      ${facts ? `<span class="find-facts">${escape(facts)}</span>` : ""}
      ${descriptors ? `<span class="find-moods">${escape(descriptors)}</span>` : ""}
      ${reason ? `<span class="find-reason">${escape(reason)}</span>` : ""}
    </span>
  </a>`;
}

export function mountFindFilm(host, pilot) {
  const params = new URLSearchParams(location.search);
  const choices = readChoices(params);
  const initialStep = Number(params.get("pick"));
  let step = Number.isSafeInteger(initialStep) && initialStep >= 0
    ? initialStep % Math.max(1,pilot.films.length) : 0;
  let featuredId = params.get("pickLead") || "";
  let skipIds = params.getAll("pickSkip").slice(0, pilot.limit);
  let matches = [];
  let visible = [];
  host.innerHTML = `<section class="find-film" aria-labelledby="find-heading">
    <h2 id="find-heading">Find a Film</h2>
    <div class="find-content">
      <form class="find-form" aria-label="Film preferences">
        ${preference("mood", moods)}
        ${preference("runtime", runtimes)}
        ${preference("era", eras(pilot.era))}
        <div class="find-actions">
          <button class="find-text-action" type="reset">${icon("reset")}Clear filters</button>
          <button class="find-text-action find-surprise" type="button" data-find-action="surprise">${icon("shuffle")}Surprise me</button>
        </div>
      </form>
      <div class="find-results">
        <p class="sr-only" aria-live="polite" aria-atomic="true"></p>
        <div class="find-selection">
          <article class="find-lead" aria-label="Featured recommendation"></article>
          <div class="find-secondary">
            <ul aria-label="More film recommendations"></ul>
            <button class="find-text-action find-next" type="button" data-find-action="next">${icon("refresh")}Show more films</button>
          </div>
        </div>
        <p class="find-empty" hidden>No films fit those choices.</p>
      </div>
    </div>
  </section>`;

  const form = host.querySelector("form");
  const selection = host.querySelector(".find-selection");
  const featured = selection.querySelector(".find-lead");
  const secondary = selection.querySelector(".find-secondary");
  const supporting = secondary.querySelector("ul");
  const feedback = host.querySelector(".find-empty");
  const status = host.querySelector("[aria-live]");
  const next = host.querySelector('[data-find-action="next"]');
  const surprise = host.querySelector('[data-find-action="surprise"]');
  const preferences = Object.fromEntries(dimensions.map(key => [key, form.elements.namedItem(key)]));

  form.addEventListener("submit", event => event.preventDefault());
  for (const key of dimensions) {
    const select = preferences[key];
    select.addEventListener("change", () => {
      choices[key] = select.value;
      step = 0;
      featuredId = "";
      skipIds = [];
      render();
    });
  }
  form.addEventListener("reset", event => {
    event.preventDefault();
    for (const key of dimensions) choices[key] = "";
    step = 0;
    featuredId = "";
    skipIds = [];
    render();
  });
  host.firstElementChild.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const { findAction } = button.dataset;
    if (findAction === "surprise" && matches.length > 1) {
      const fresh = matches.filter(film => !visible.some(shown => shown.id === film.id));
      const pool = fresh.length ? fresh : matches.filter(film => film.id !== visible[0]?.id);
      featuredId = pool[Math.floor(Math.random() * pool.length)].id;
    } else if (findAction === "next" && matches.length > pilot.limit) {
      step = alternateFilmStep(matches, choices, pilot.era, step, pilot.limit, undefined, visible);
      skipIds = visible.map(film => film.id);
      featuredId = "";
    } else return;
    render();
  });
  render(false);

  function urlForChoices() {
    const query = new URLSearchParams();
    if (params.has("explore")) query.set("explore", params.get("explore"));
    for (const name of dimensions) {
      if (choices[name]) query.set(name, choices[name]);
    }
    if (step) query.set("pick", String(step));
    if (featuredId) query.set("pickLead", featuredId);
    for (const id of skipIds) query.append("pickSkip", id);
    return `/screening-room${query.size ? `?${query}` : ""}#find-a-film`;
  }

  function render(updateLocation = true) {
    matches = findFilms(pilot.films, choices, pilot.era);
    const selectedFilm = matches.find(film => film.id === featuredId);
    if (!selectedFilm) featuredId = "";
    skipIds = skipIds.filter(id => matches.some(film => film.id === id));
    visible = featureFilm(presentFilmGroup(matches, choices, pilot.era, step, pilot.limit, skipIds), selectedFilm);
    const back = urlForChoices();
    if (updateLocation) history.replaceState(history.state, "", back);
    for (const key of dimensions) preferences[key].value = choices[key];
    surprise.disabled = matches.length <= 1;
    next.hidden = matches.length <= pilot.limit;
    const count = visible.length;
    const limited = count === 1 ? "One matching film. " : count === 2 ? "Two matching films. " : "";
    status.textContent = count ? `${limited}Featured recommendation: ${visible[0].title}.` : feedback.textContent;
    selection.hidden = !visible.length;
    secondary.hidden = visible.length < 2;
    featured.innerHTML = visible.length ? resultCard(visible[0], choices.mood, back, true) : "";
    supporting.innerHTML = visible.slice(1).map(film =>
      `<li class="find-support">${resultCard(film, choices.mood, back, false)}</li>`).join("");
    feedback.hidden = Boolean(count);

    for (const img of selection.querySelectorAll("img")) {
      if (img.complete && img.currentSrc && !img.naturalWidth) img.hidden = true;
      img.addEventListener("error",() => { img.hidden = true; }, { once:true });
    }
  }
}
