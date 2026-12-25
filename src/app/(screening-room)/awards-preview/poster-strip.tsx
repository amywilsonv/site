"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import e from "./editorial.module.css";

const speed = 16;
const interactionDelay = 650;

export function PosterStrip({ children, start }: { children: (copy: boolean) => ReactNode; start: number }) {
  const rail = useRef<HTMLOListElement>(null);
  const loopWidth = useRef(0);
  const written = useRef(0);
  const fraction = useRef(0);
  const pointer = useRef<{ id: number; x: number; left: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const hovering = useRef(false);
  const holdUntil = useRef(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  function place(element: HTMLOListElement, left: number) {
    const period = loopWidth.current;
    element.scrollLeft = period ? period + ((left % period) + period) % period : left;
    written.current = element.scrollLeft;
  }

  useLayoutEffect(() => {
    const element = rail.current;
    if (!element) return;
    const measure = () => {
      const old = loopWidth.current;
      const count = element.children.length / 3;
      const period = reduced || !count ? 0 :
        (element.children[count] as HTMLElement).offsetLeft - (element.firstElementChild as HTMLElement).offsetLeft;
      const progress = old ? (((written.current % old) + old) % old) / old : 0;
      loopWidth.current = period;
      const offset = progress * period;
      place(element, reduced ? 0 : offset);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [reduced]);

  useEffect(() => {
    const element = rail.current;
    if (!element || reduced || paused) return;
    let frame = 0;
    let previous = 0;
    const advance = (time: number) => {
      const elapsed = previous ? Math.min(time - previous, 50) : 0;
      previous = time;
      if (!document.hidden && loopWidth.current && !hovering.current && !pointer.current
          && !element.matches(":focus-within") && time >= holdUntil.current) {
        fraction.current += elapsed * speed / 1000;
        const step = Math.floor(fraction.current);
        fraction.current -= step;
        place(element, element.scrollLeft + step);
        // Native scroll offsets can be quantized. Carry the subpixel remainder on
        // the list items so slow motion stays smooth without changing their layout.
        element.style.setProperty("--strip-offset", `${-fraction.current}px`);
      }
      frame = requestAnimationFrame(advance);
    };
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      previous = 0;
      if (entry.isIntersecting) frame = requestAnimationFrame(advance);
    });
    observer.observe(element);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [reduced, paused]);

  function finish(event: PointerEvent<HTMLOListElement>) {
    if (pointer.current?.id !== event.pointerId) return;
    suppressClick.current = pointer.current.moved;
    pointer.current = null;
    holdUntil.current = performance.now() + interactionDelay;
    delete event.currentTarget.dataset.dragging;
  }

  return <>
    <div className={e.stripControls}>
      {!reduced && <button type="button" className={e.stripPlayback}
        aria-label={paused ? "Play poster strip" : "Pause poster strip"} onClick={() => setPaused(value => !value)}>
        <span className={paused ? e.playIcon : e.pauseIcon} aria-hidden="true" />
      </button>}
    </div>
    <ol ref={rail} id="awards-contender-posters" className={e.posterStrip} data-loop={reduced ? undefined : ""} start={start}
      aria-label="Contender posters" tabIndex={0}
      onPointerLeave={() => { hovering.current = false; if (!rail.current?.dataset.dragging) pointer.current = null; }}
      onPointerDown={event => {
        suppressClick.current = false;
        if (event.button !== 0 || event.pointerType === "touch") return;
        pointer.current = { id: event.pointerId, x: event.clientX, left: event.currentTarget.scrollLeft, moved: false };
      }}
      onPointerMove={event => {
        if (event.pointerType === "touch") return;
        hovering.current = event.target instanceof Element && !!event.target.closest("li > a");
        const drag = pointer.current;
        if (!drag || drag.id !== event.pointerId) return;
        const offset = event.clientX - drag.x;
        if (!drag.moved && Math.abs(offset) < 5) return;
        if (!drag.moved) {
          event.currentTarget.setPointerCapture(event.pointerId);
          event.currentTarget.dataset.dragging = "true";
          drag.moved = true;
        }
        place(event.currentTarget, drag.left - offset);
      }}
      onPointerOut={event => {
        const card = event.target instanceof Element ? event.target.closest("li > a") : null;
        if (card && (!(event.relatedTarget instanceof Node) || !card.contains(event.relatedTarget))) hovering.current = false;
      }}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
      onClickCapture={event => {
        if (suppressClick.current && event.detail) { event.preventDefault(); event.stopPropagation(); }
        suppressClick.current = false;
      }}
      onDragStart={event => event.preventDefault()}
      onWheel={event => {
        if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) holdUntil.current = performance.now() + interactionDelay;
      }}
      onScroll={event => {
        const element = event.currentTarget;
        if (!loopWidth.current || element.scrollLeft === written.current) return;
        holdUntil.current = performance.now() + interactionDelay;
        written.current = element.scrollLeft;
      }}
      onKeyDown={event => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        place(event.currentTarget, event.currentTarget.scrollLeft +
          (event.key === "ArrowRight" ? 1 : -1) * event.currentTarget.clientWidth * .55);
      }}>
      {!reduced && <Fragment key="before">{children(true)}</Fragment>}
      <Fragment key="original">{children(false)}</Fragment>
      {!reduced && <Fragment key="after">{children(true)}</Fragment>}
    </ol>
  </>;
}
