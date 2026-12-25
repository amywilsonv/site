"use client";

import { useEffect } from "react";
import { restoreFilmOrigin, trackFilmOrigins } from "../../../public/awards-intelligence/screening-room-context.mjs";

export function ScreeningRoomNavigation() {
  useEffect(() => {
    const stop = trackFilmOrigins();
    const cancel = restoreFilmOrigin();
    return () => { stop(); cancel(); };
  }, []);
  return null;
}
