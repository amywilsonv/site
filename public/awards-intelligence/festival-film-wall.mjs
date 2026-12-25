export const escape = value => String(value ?? "").replace(/[&<>"']/g, char =>
  ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]);

export function filmWithOrigin(href, back) {
  return `${href}?${new URLSearchParams({ back })}`;
}

export function startFrame(value, films) {
  return Math.min(Math.max(0, films.length - 1), Math.max(0, Number.parseInt(value, 10) || 0));
}

export function wallMarkup(films, selected, back) {
  const active = films[selected];
  const label = films.length === 1 ? "Festival Highlights" :
    "Festival Highlights. Use the arrow keys to preview, Enter to select, and Enter again to open the profile.";
  return `
    <div class="circuit-wall-scroll" role="group" aria-label="${label}">
      <div class="circuit-frames">${films.map((film, i) => `
        <a data-frame="${i}" tabindex="${i === selected ? "0" : "-1"}" ${i === selected ? 'data-active aria-current="true"' : ""} data-sr-film
          aria-label="${escape(film.title)}" href="${escape(filmWithOrigin(film.href, back))}" draggable="false">
          <img alt="" src="${escape(film.still)}" loading="lazy" decoding="async" draggable="false">
          <span class="circuit-artwork-fallback" aria-hidden="true">${escape(film.title)}</span>
        </a>`).join("")}</div>
    </div>
    <div class="circuit-wall-progress" aria-hidden="true" hidden><span></span></div>
    <div class="circuit-film-details">
      <div><strong>${escape(active.title)}</strong><span>${escape(active.director)}</span>
        <small>${escape(active.recognition || active.section)}</small></div>
      <a class="circuit-action" data-sr-film href="${escape(filmWithOrigin(active.href, back))}">Film profile</a>
    </div>`;
}

export function wireArtworkFallback(wall) {
  const events = new AbortController();
  function setFailed(image, failed) {
    image.closest("[data-frame]")?.toggleAttribute("data-artwork-failed", failed);
  }
  wall.addEventListener("error", event => {
    if (event.target instanceof HTMLImageElement) setFailed(event.target, true);
  }, { capture: true, signal: events.signal });
  wall.addEventListener("load", event => {
    if (event.target instanceof HTMLImageElement) setFailed(event.target, false);
  }, { capture: true, signal: events.signal });
  for (const image of wall.querySelectorAll("[data-frame] img")) {
    if (image.complete) setFailed(image, !image.naturalWidth);
  }
  return () => events.abort();
}

export function wireWall(wall, films, initial, origin, onSelect = () => {}) {
  const detachArtwork = wireArtworkFallback(wall);
  const events = new AbortController();
  const { signal } = events;
  const scroll = wall.querySelector(".circuit-wall-scroll");
  const track = scroll.firstElementChild;
  const progress = wall.querySelector(".circuit-wall-progress");
  const frames = [...track.children];
  const caption = wall.querySelector(".circuit-film-details");
  let committed = initial;
  let preview = initial;
  const profile = caption.querySelector("a");
  let drag;
  let swallowClick = false;
  let revealSelection = false;

  function show(index) {
    if (preview === index) return;
    preview = index;
    const film = films[index];
    for (const [i, frame] of frames.entries()) frame.toggleAttribute("data-active", i === index);
    caption.querySelector("strong").textContent = film.title;
    caption.querySelector("span").textContent = film.director;
    caption.querySelector("small").textContent = film.recognition || film.section;
    profile.href = filmWithOrigin(film.href, origin(committed));
  }

  function commit(index) {
    committed = index;
    const back = origin(index);
    for (const [i, frame] of frames.entries()) {
      frame.tabIndex = i === index ? 0 : -1;
      if (i === index) frame.setAttribute("aria-current", "true");
      else frame.removeAttribute("aria-current");
      frame.href = filmWithOrigin(films[i].href, back);
    }
    show(index);
    profile.href = filmWithOrigin(films[index].href, back);
    onSelect(index);
  }

  function showFrame(index) {
    const frame = frames[index].getBoundingClientRect();
    const viewport = scroll.getBoundingClientRect();
    const edge = 5;
    if (frame.left < viewport.left + edge) scroll.scrollLeft += frame.left - viewport.left - edge;
    else if (frame.right > viewport.right - edge) scroll.scrollLeft += frame.right - viewport.right + edge;
  }

  function syncProgress() {
    const width = scroll.clientWidth;
    const total = scroll.scrollWidth;
    progress.hidden = total - width < 2;
    if (!progress.hidden) {
      progress.style.setProperty("--circuit-progress-size", `${100 * width / total}%`);
      progress.style.setProperty("--circuit-progress-start", `${100 * scroll.scrollLeft / total}%`);
    }
  }

  const observer = new ResizeObserver(syncProgress);
  observer.observe(scroll);
  observer.observe(track);
  scroll.addEventListener("scroll", syncProgress, { signal, passive: true });
  scroll.addEventListener("keydown", event => {
    const keys = { ArrowLeft: preview - 1, ArrowRight: preview + 1, Home: 0, End: frames.length - 1 };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    const index = Math.max(0, Math.min(keys[event.key], frames.length - 1));
    revealSelection = true;
    show(index);
    frames[index].focus({ preventScroll: true });
    showFrame(index);
  }, { signal });
  scroll.addEventListener("transitionend", event => {
    if (revealSelection && event.target === frames[preview] && event.propertyName === "width") {
      showFrame(preview);
      revealSelection = false;
    }
  }, { signal });

  scroll.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    revealSelection = false;
    if (event.pointerType === "mouse") {
      drag = { id: event.pointerId, start: event.clientX, scrollLeft: scroll.scrollLeft, moved: false };
    }
  }, { signal });
  scroll.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId || event.buttons !== 1) return;
    const dx = event.clientX - drag.start;
    if (!drag.moved && Math.abs(dx) < 7) return;
    if (!drag.moved) scroll.setPointerCapture(event.pointerId);
    drag.moved = true;
    scroll.classList.add("wall-dragging");
    scroll.scrollLeft = drag.scrollLeft - dx;
  }, { signal });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    swallowClick = drag.moved;
    drag = undefined;
    scroll.classList.remove("wall-dragging");
    if (swallowClick) setTimeout(() => { swallowClick = false; }, 0);
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    scroll.addEventListener(type, endDrag, { signal });
  }

  scroll.addEventListener("pointerover", event => {
    const frame = event.target.closest("[data-frame]");
    if (frame && !drag?.moved && event.pointerType === "mouse") {
      revealSelection = false;
      show(Number(frame.dataset.frame));
    }
  }, { signal });
  scroll.addEventListener("pointerleave", event => {
    if (event.pointerType === "mouse") show(committed);
  }, { signal });
  scroll.addEventListener("focusin", event => {
    const frame = event.target.closest("[data-frame]");
    if (frame?.matches(":focus-visible")) show(Number(frame.dataset.frame));
  }, { signal });
  wall.addEventListener("focusout", event => {
    if (!wall.contains(event.relatedTarget)) show(committed);
  }, { signal });
  scroll.addEventListener("click", event => {
    const frame = event.target.closest("[data-frame]");
    if (swallowClick) {
      event.preventDefault();
      return;
    }
    if (!frame || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const index = Number(frame.dataset.frame);
    if (index === committed) return;
    event.preventDefault();
    commit(index);
  }, { signal });

  const layout = requestAnimationFrame(() => {
    if (initial) showFrame(initial);
    syncProgress();
  });
  return () => {
    cancelAnimationFrame(layout);
    observer.disconnect();
    events.abort();
    detachArtwork();
  };
}

export function editionWallOrigin(path, selected) {
  const url = new URL(path, "https://screening-room.local");
  url.searchParams.set("circuitFilm", String(selected));
  return url.pathname + url.search + "#edition-wall";
}
