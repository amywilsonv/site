// Shared navigation contract. The classic pages retain their original header if
// the enhancement cannot load. Their routing and search scripts stay in place.
(async function initScreeningRoomNavigation() {
  const original = document.querySelector("header.site-header");
  if (!original) return;
  try {
    const [config, status] = await Promise.all([
      fetch("/awards-intelligence/screening-room-nav.json").then(r => r.json()),
      fetch("/screening-room/forecast-status", { cache: "no-store" })
        .then(r => r.ok ? r.json() : {}).catch(() => ({})),
    ]);
    const header = document.createElement("header");
    header.className = "sr-product-header";
    function link(label, href, className) {
      const anchor = document.createElement("a");
      anchor.textContent = label;
      anchor.href = href;
      if (className) anchor.className = className;
      return anchor;
    }
    header.append(link(config.brand, "/screening-room/", "sr-brand"));
    const nav = document.createElement("nav");
    nav.setAttribute("aria-label", "Screening Room");
    for (const item of config.items) {
      const anchor = link(item.label, status.enabled ? item.href : item.fallback || item.href);
      anchor.dataset.section = item.key;
      nav.append(anchor);
    }
    header.append(nav, link(config.portfolio.label + " ↗", config.portfolio.href, "sr-portfolio"));
    const search = original.querySelector(".quick-search");
    if (search) header.append(search);
    original.replaceWith(header);

    function sync() {
      const hash = location.hash;
      const route = document.body.dataset.route;
      const key = hash === "#festival-radar" ? "festivals" : hash === "#awards-intelligence" || route === "awards" ? "awards"
        : hash === "#about" || route === "about" ? "about" : "discover";
      if (status.enabled && key === "awards") {
        location.replace("/screening-room/awards" + location.search);
        return;
      }
      for (const anchor of nav.querySelectorAll("a")) {
        if (anchor.dataset.section === key) anchor.setAttribute("aria-current", "page");
        else anchor.removeAttribute("aria-current");
      }
    }
    window.addEventListener("hashchange", sync);
    window.addEventListener("screening-room:route", sync);
    sync();
  } catch {
    // Existing links remain available if the shared navigation is unavailable.
  }
})();
