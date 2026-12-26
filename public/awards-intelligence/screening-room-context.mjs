const local = "https://screening-room.local";
const filmOrigins = /^\/screening-room(?:\/(?:library|awards(?:\/nomination-forecast)?|collections\/[a-z0-9-]+|festivals(?:\/[a-z0-9-]+)*)?)?\/?$/;

export const fullRankings = "/screening-room/awards#full-rankings";

export function safeFilmOrigin(value) {
  if (typeof value !== "string" || value.length > 1800 || !value.startsWith("/screening-room")) return "";
  const url = new URL(value, local);
  if (url.origin !== local || !filmOrigins.test(url.pathname) || /(?:^|[\\/])\.\.?[/\\]/.test(value.split(/[?#]/, 1)[0])) return "";
  url.searchParams.delete("sr_return");
  return url.pathname.replace(/\/$/, "") + url.search + url.hash;
}

export function filmReturn(origin = "") {
  const url = new URL(origin, local);
  url.searchParams.set("sr_return", "1");
  return url.pathname + url.search + url.hash;
}

const storage = "screening-room:film-origin";
const rails = ["discoverFilmStrip", "awards-contender-posters"];

export function rememberFilmOrigin(origin = "") {
  try {
    sessionStorage.setItem(storage, JSON.stringify({
      origin: safeFilmOrigin(origin),
      y: window.scrollY,
      rails: Object.fromEntries(rails.map(id => [id, document.getElementById(id)?.scrollLeft])),
    }));
  } catch {
    // The link still carries the originating page and filters.
  }
}

export function restoreFilmOrigin() {
  const url = new URL(location.href);
  if (!url.searchParams.has("sr_return")) return () => {};
  url.searchParams.delete("sr_return");
  const destination = url.pathname + url.search + url.hash;
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(storage) || "null");
        if (saved?.origin === safeFilmOrigin(destination)) {
          if (Number.isFinite(saved.y)) window.scrollTo({ top: saved.y, behavior: "instant" });
          for (const id of rails) {
            const rail = document.getElementById(id);
            if (rail && Number.isFinite(saved.rails?.[id])) rail.scrollLeft = saved.rails[id];
          }
          sessionStorage.removeItem(storage);
        } else if (url.hash) {
          document.getElementById(url.hash.slice(1))?.scrollIntoView();
        }
      } catch {
        // Storage is optional.
      }
      history.replaceState(history.state, "", destination);
    });
  });
  return () => cancelAnimationFrame(frame);
}

export function trackFilmOrigins() {
  function remember(event) {
    const link = event.target?.closest?.("a[data-sr-film]");
    if (!link) return;
    const target = new URL(link.href);
    if (link.dataset.srFilm === "awards" && location.pathname === "/screening-room/awards") {
      const current = new URL(location.href);
      const linkOrigin = new URL(safeFilmOrigin(target.searchParams.get("back")) || current.pathname, local);
      if (linkOrigin.searchParams.get("view") === "history") {
        for (const key of ["compare", "snapshot"]) {
          if (linkOrigin.searchParams.has(key)) current.searchParams.set(key, linkOrigin.searchParams.get(key));
        }
        if (!current.hash) current.hash = linkOrigin.hash;
      }
      const rankings = document.getElementById("full-rankings");
      if (rankings?.open) {
        current.searchParams.set("rankings", "open");
        const term = rankings.querySelector("input")?.value;
        if (term) current.searchParams.set("rankedSearch", term.slice(0, 120));
        else current.searchParams.delete("rankedSearch");
        const limit = rankings.dataset.limit;
        if (limit && limit !== "0") current.searchParams.set("rankedLimit", limit);
        else current.searchParams.delete("rankedLimit");
      } else {
        for (const key of ["rankings", "rankedSearch", "rankedLimit"]) current.searchParams.delete(key);
      }
      const back = safeFilmOrigin(current.pathname + current.search + current.hash);
      target.searchParams.set("back", back);
      link.href = target.href;
    }
    const back = safeFilmOrigin(target.searchParams.get("back"));
    if (back) rememberFilmOrigin(back);
  }
  document.addEventListener("click", remember, true);
  document.addEventListener("auxclick", remember, true);
  return () => {
    document.removeEventListener("click", remember, true);
    document.removeEventListener("auxclick", remember, true);
  };
}
