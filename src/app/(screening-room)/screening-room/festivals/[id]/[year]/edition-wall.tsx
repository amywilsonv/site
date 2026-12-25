"use client";

import { useEffect, useRef } from "react";
import { editionWallOrigin, wallMarkup, wireArtworkFallback, wireWall } from "../../../../../../../public/awards-intelligence/festival-film-wall.mjs";

export type Film = { title: string; director: string; section: string; recognition?: string; festivalPrize?: string; still: string; href: string };

export function EditionWall({ films, initial, path }: { films: Film[]; initial: number; path: string }) {
  const wall = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const node = section.current;
    const button = toggle.current;
    const frames = wall.current;
    if (!node || !frames) return;
    if (!button) return wireArtworkFallback(frames);
    try {
      if (JSON.parse(sessionStorage.getItem("screening-room:circuit") || "null")?.paused) {
        node.dataset.pause = "true";
        button.setAttribute("aria-pressed", "true");
      }
    } catch { /* Motion can still be controlled on this page. */ }
    return wireWall(frames, films, initial, (index: number) => editionWallOrigin(path, index));
  }, [films, initial, path]);

  function toggleMotion() {
    const paused = section.current?.dataset.pause !== "true";
    if (section.current) section.current.dataset.pause = String(paused);
    toggle.current?.setAttribute("aria-pressed", String(paused));
  }

  return <section id="edition-wall" ref={section} aria-labelledby="edition-wall-title">
    <header className="circuit-programme-header">
      <h2 id="edition-wall-title">Festival Highlights</h2>
      {films.length > 1 && <button type="button" ref={toggle} className="circuit-action circuit-motion" aria-pressed="false" onClick={toggleMotion}>Pause motion</button>}
    </header>
    <div ref={wall} className="circuit-projections edition-projections" data-highlight-count={films.length}
      dangerouslySetInnerHTML={{ __html: wallMarkup(films, initial, editionWallOrigin(path, initial)) }} />
  </section>;
}
