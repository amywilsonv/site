import { circuitPosition, circuitStatus, officialProgrammeStatus, circuitToday, festivalEditionHref, formatEditionDates, circuitWall, preferredEdition, programmeIsPublic, selectCircuit } from "./festival-circuit-policy.mjs";
import { escape, startFrame, wallMarkup, wireWall } from "./festival-film-wall.mjs";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const sessionKey = "screening-room:circuit";
const reviewDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

function readSession() {
  try { return JSON.parse(sessionStorage.getItem(sessionKey)); }
  catch { return null; }
}

function writeSession(value) {
  try { sessionStorage.setItem(sessionKey, JSON.stringify(value)); }
  catch { /* The circuit remains usable without storage. */ }
}

export function mountCircuit(host, { festivals, policy, replays }) {
  const params = new URLSearchParams(location.search);
  const replay = params.get("circuitReplay");
  const isReplay = Object.hasOwn(replays, replay);
  const currentDay = circuitToday();
  const today = isReplay ? replays[replay] : currentDay;
  const { selection } = selectCircuit(festivals, today, policy);
  const saved = readSession();
  const explicit = params.get("circuit");
  let index = festivals.findIndex(festival => festival.id === (explicit || (!isReplay && saved?.festival)));
  if (index < 0) index = festivals.indexOf(selection.festival);
  let edition = chooseEdition(festivals[index], explicit && params.get("circuitYear"));
  let currentFilm = startFrame(params.get("circuitFilm"), circuitWall(festivals[index], edition, today, policy).films);
  let drag;
  let blockClick = false;
  let disposeWall;
  let restoreAnchoring;

  host.innerHTML = `<section class="circuit" aria-labelledby="circuit-heading">
    <header class="circuit-header">
      <h2 id="circuit-heading">Festival Circuit</h2>
    </header>
    <div class="circuit-navigation">
      <div class="circuit-timeline" aria-hidden="true">
        <div class="circuit-calendar">${months.map(month => `<span>${month}</span>`).join("")}</div>
        <div class="circuit-line"><span></span></div>
      </div>
      <div class="circuit-ribbon">
        <div class="circuit-track" role="radiogroup" aria-label="Choose a film festival">
          ${festivals.map((festival, i) => `<button type="button" role="radio" data-stop="${i}" aria-label="${escape(festival.fullName)}">${escape(festival.name)}</button>`).join("")}
        </div>
      </div>
    </div>
    <div class="circuit-body">
      <h3 class="circuit-festival-title"></h3>
      <div class="circuit-information">
        <p class="circuit-festival-meta"><span class="circuit-place"></span><span class="circuit-dates"></span><span class="circuit-context"></span></p>
        <a class="circuit-action circuit-edition-link">Explore festival</a>
      </div>
      <div class="circuit-milestones" hidden></div>
      <section class="circuit-programme-preview" aria-label="Festival films" hidden>
        <header class="circuit-programme-header" hidden>
          <h4></h4><a class="circuit-action circuit-preview-link"></a>
        </header>
        <div class="circuit-projections circuit-projections-discover"></div>
      </section>
    </div>
    <p class="circuit-sr" role="status"></p>
  </section>`;

  const section = host.firstElementChild;
  const ribbon = section.querySelector(".circuit-ribbon");
  const track = section.querySelector(".circuit-track");
  const stops = [...track.children];
  const title = section.querySelector(".circuit-festival-title");
  const projections = section.querySelector(".circuit-projections");
  const programme = section.querySelector(".circuit-programme-preview");
  const editionLink = section.querySelector(".circuit-edition-link");
  const previewLink = programme.querySelector(".circuit-preview-link");
  const prior = programme.querySelector("header");
  const milestones = section.querySelector(".circuit-milestones");
  const status = section.querySelector("[role=status]");

  track.addEventListener("click", event => {
    const stop = event.target.closest("[data-stop]");
    if (stop && !blockClick) {
      select(Number(stop.dataset.stop));
      stop.focus({ preventScroll: true });
    }
  });
  track.addEventListener("pointerdown", event => {
    track.dataset.pointerFocus = "true";
    if (event.pointerType === "mouse" && event.button === 0) event.preventDefault();
  });
  track.addEventListener("focusout", event => {
    if (!track.contains(event.relatedTarget)) delete track.dataset.pointerFocus;
  });
  track.addEventListener("keydown", event => {
    delete track.dataset.pointerFocus;
    const directions = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    const direction = directions[event.key];
    const end = { Home: 0, End: stops.length - 1 }[event.key];
    if (direction === undefined && end === undefined) return;
    event.preventDefault();
    select(end ?? (index + direction + stops.length) % stops.length);
    stops[index].focus({ preventScroll: true });
  });
  ribbon.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, width: stops[0].offsetWidth };
  });
  ribbon.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (!drag.moving && Math.abs(dx) < 9) return;
    if (!drag.moving) ribbon.setPointerCapture(event.pointerId);
    drag.moving = true;
    ribbon.classList.add("circuit-dragging");
    const edge = (index === 0 && dx > 0) || (index === stops.length - 1 && dx < 0);
    track.style.setProperty("--circuit-drag", `${edge ? dx / 4 : dx}px`);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) ribbon.addEventListener(type, finishDrag);

  render(false);

  return () => {
    disposeWall?.();
    cancelAnimationFrame(restoreAnchoring);
    document.documentElement.classList.remove("circuit-changing");
  };

  function finishDrag(event) {
    // A touch starts with implicit capture on the button before the ribbon takes over.
    if (event.type === "lostpointercapture" && event.target !== ribbon) return;
    if (drag?.id !== event.pointerId) return;
    const { moving, x, width } = drag;
    drag = undefined;
    ribbon.classList.remove("circuit-dragging");
    track.style.removeProperty("--circuit-drag");
    if (!moving || event.type !== "pointerup") return;
    blockClick = true;
    setTimeout(() => { blockClick = false; }, 0);
    const dx = event.clientX - x;
    if (Math.abs(dx) < 28) return;
    const shift = Math.sign(dx) * Math.max(1, Math.round(Math.abs(dx) / width));
    const focusWasInRibbon = ribbon.contains(document.activeElement);
    select(Math.min(stops.length - 1, Math.max(0, index - shift)));
    if (focusWasInRibbon) stops[index].focus({ preventScroll: true });
  }

  function chooseEdition(festival, year) {
    return festival.editions.find(item => item.year === year) ||
      preferredEdition(festival, today);
  }

  function select(newIndex, choice = chooseEdition(festivals[newIndex])) {
    const festival = festivals[newIndex].id;
    if (!isReplay) writeSession({ festival });
    if (newIndex === index && edition === choice) return;
    const direction = newIndex < index ? -1 : 1;
    index = newIndex;
    edition = choice;
    currentFilm = 0;
    section.style.setProperty("--circuit-direction", direction);
    const y = scrollY;
    const documentRoot = document.documentElement;
    documentRoot.classList.add("circuit-changing");
    cancelAnimationFrame(restoreAnchoring);
    render(true);
    // Keep the ribbon anchored when a wall disappears and the sections below move up.
    window.scrollTo({ top: y, behavior: "instant" });
    restoreAnchoring = requestAnimationFrame(() => documentRoot.classList.remove("circuit-changing"));
  }

  function origin(selected, preserveEdition = true) {
    const query = new URLSearchParams(location.search);
    query.delete("sr_return");
    query.delete("circuitView");
    query.set("circuit", festivals[index].id);
    if (preserveEdition) query.set("circuitYear", edition.year);
    else query.delete("circuitYear");
    if (selected === undefined) query.delete("circuitFilm");
    else query.set("circuitFilm", String(selected));
    return `/screening-room?${query}#festival-circuit`;
  }

  function editionDestination(target, selected) {
    const query = new URLSearchParams({ back: origin(selected) });
    if (isReplay) query.set("circuitReplay", replay);
    if (selected !== undefined) query.set("circuitFilm", String(selected));
    return `${festivalEditionHref(festivals[index].id, target.year)}?${query}`;
  }

  function render(updateLocation) {
    const festival = festivals[index];
    const programmeWall = circuitWall(festival, edition, today, policy);
    const { films } = programmeWall;
    const isPrevious = programmeWall.edition !== edition;
    const context = circuitStatus(edition, today);
    const upcoming = today < edition.start;
    section.style.setProperty("--circuit-date", `${circuitPosition(edition.start)}%`);
    track.style.setProperty("--circuit-stop", index);
    for (const [i, stop] of stops.entries()) {
      stop.tabIndex = i === index ? 0 : -1;
      stop.setAttribute("aria-checked", String(i === index));
    }
    const date = formatEditionDates(edition);
    const previous = title.firstElementChild;
    if (previous && previous.textContent !== festival.fullName) {
      previous.className = "circuit-title-leaving";
      previous.setAttribute("aria-hidden", "true");
      previous.addEventListener("animationend", () => previous.remove(), { once: true });
    }
    title.replaceChildren(Object.assign(document.createElement("span"), { textContent: festival.fullName }));
    if (previous?.className === "circuit-title-leaving" &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches) title.append(previous);
    section.querySelector(".circuit-place").textContent = edition.place;
    section.querySelector(".circuit-dates").textContent = date;
    const editionStatus = `${context} · ${officialProgrammeStatus(edition, today)}`;
    section.querySelector(".circuit-context").textContent = isReplay
      ? `${editionStatus} · As of ${reviewDate.format(new Date(today))}` : editionStatus;
    editionLink.href = editionDestination(edition, isPrevious ? undefined : currentFilm);

    const notes = [];
    const notice = edition.advanceNotice;
    if (upcoming && !programmeIsPublic(edition, today) && notice?.published <= today) {
      if (notice.programme) notes.push(`Programme expected in ${notice.programme}`);
      if (notice.tickets) notes.push(notice.tickets);
    }
    milestones.hidden = !notes.length;
    milestones.innerHTML = notes.map(note => `<span>${escape(note)}</span>`).join("");

    disposeWall?.();
    programme.hidden = !films.length;
    prior.hidden = !isPrevious;
    if (films.length) {
      if (isPrevious) {
        prior.querySelector("h4").textContent = `Discoveries from ${programmeWall.edition.year}`;
        previewLink.textContent = `${programmeWall.edition.year} programme`;
        previewLink.href = editionDestination(programmeWall.edition, currentFilm);
      }
      projections.innerHTML = wallMarkup(films, currentFilm, origin(currentFilm));
      if (updateLocation) projections.firstElementChild.classList.add("circuit-wall-entering");
      disposeWall = wireWall(projections, films, currentFilm, origin, selected => {
        currentFilm = selected;
        if (isPrevious) previewLink.href = editionDestination(programmeWall.edition, selected);
        else editionLink.href = editionDestination(edition, selected);
      });
    } else {
      projections.replaceChildren();
    }
    if (updateLocation) {
      history.replaceState(history.state, "", origin(undefined, false));
      status.textContent = `${festival.fullName}, ${date}. ${context}.`;
    }
  }
}
