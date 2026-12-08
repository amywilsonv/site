"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { EditorialStory } from "./editorial-data";
import s from "./editorial.module.css";

const motionQuery = "(prefers-reduced-motion: reduce)";
const rotateAfter = 8_000;

function watchMotion(onChange: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function watchVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

export function EditorialStill({ artwork, artworkTitle, priority = false }: Pick<EditorialStory, "artwork" | "artworkTitle"> & { priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  const onImage = useCallback((element: HTMLImageElement | null) => {
    if (element?.complete && !element.naturalWidth) setFailed(true);
  }, []);
  if (!artwork || failed) return null;
  return <>
    {/* The source is already a size-limited, reviewed TMDb CDN derivative. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img ref={onImage} src={artwork.url} alt="" fetchPriority={priority ? "high" : "low"} loading={priority ? "eager" : "lazy"}
      onError={() => setFailed(true)} draggable={false} className={s.still}
      style={{ "--position": artwork.position, "--position-mobile": artwork.mobilePosition } as CSSProperties} />
    <span className={s.artCredit} title={artwork.illustration ? "Synthetic artwork" : "Film still via TMDb"}>
      {!artwork.illustration && <span className="sr-only">Film still via TMDb from </span>}{artworkTitle}
    </span>
  </>;
}

export function EditorialFeature({ stories }: { stories: EditorialStory[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduced = useSyncExternalStore(watchMotion, () => window.matchMedia(motionQuery).matches, () => true);
  const hidden = useSyncExternalStore(watchVisibility, () => document.hidden, () => false);
  const rotating = stories.length > 1 && !paused && !hovering && !focused && !reduced && !hidden;
  const activeIndex = index % Math.max(stories.length, 1);
  const step = (offset: number) => setIndex(value => (value + offset + stories.length) % stories.length);
  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => setIndex((activeIndex + 1) % stories.length), rotateAfter);
    return () => window.clearTimeout(timer);
  }, [activeIndex, rotating, stories.length]);

  return <section className={s.feature} aria-label="The Latest" aria-roledescription={stories.length > 1 ? "carousel" : undefined}
    onPointerEnter={event => { if (event.pointerType !== "touch") setHovering(true); }}
    onPointerLeave={() => setHovering(false)}
    onFocus={() => setFocused(true)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    {stories.length === 0 && <div className={s.empty}>
      <p className={s.featureLabel}>The Latest</p>
      <p>Season updates will appear here as verified results come in.</p>
    </div>}
    {stories.map((story, position) => {
      const active = activeIndex === position;
      return <article key={story.id} className={s.slide} data-active={active} aria-hidden={!active} inert={!active}>
        <EditorialStill artwork={story.artwork} artworkTitle={story.artworkTitle} priority={position === 0} />
        <div className={s.scrim} />
        <div className={s.storyCopy}>
          <p className={s.featureLabel}>The Latest</p>
          <h2>{story.headline}</h2>
          <p>{story.description}</p>
          <a href={story.href}>{story.linkLabel}</a>
        </div>
      </article>;
    })}
    {stories.length > 1 && <>
      <div className={s.controls} role="group" aria-label="Editorial feature controls">
        <button type="button" onClick={() => step(-1)} aria-label="Previous story">
          <span className={s.previousIcon} aria-hidden="true" />
        </button>
        {!reduced && <button type="button" onClick={() => setPaused(value => !value)}
          aria-label={paused ? "Resume story rotation" : "Pause story rotation"}>
          <span className={paused ? s.playIcon : s.pauseIcon} aria-hidden="true" />
        </button>}
        <button type="button" onClick={() => step(1)} aria-label="Next story">
          <span className={s.nextIcon} aria-hidden="true" />
        </button>
      </div>
      <span className="sr-only" aria-live={rotating ? "off" : "polite"}>
        Story {activeIndex + 1} of {stories.length}. {stories[activeIndex].headline}
      </span>
    </>}
  </section>;
}
