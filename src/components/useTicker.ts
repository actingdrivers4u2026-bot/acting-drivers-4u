"use client";

import { useEffect, useMemo, useState } from "react";

export interface TripLive {
  state: "idle" | "running" | "paused" | "finished";
  startedAt: string | null;
  elapsedMs: number;
  pausedMs: number;
  activeMs: number;
  serverNow: number;
  final: { total: number; lines: unknown[]; paidMethod: string | null; paid: boolean } | null;
}

export const hms = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
};

/** Counts up between server updates. The server gives the times; the phone only adds the seconds since the last update. */
export function useTicker(trip: TripLive | null) {
  const base = useMemo(() => Date.now(), [trip]); // eslint-disable-line react-hooks/exhaustive-deps
  const [, tick] = useState(0);
  const live = trip && (trip.state === "running" || trip.state === "paused");
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [live]);
  if (!trip) return { elapsed: 0, paused: 0, active: 0 };
  const d = live ? Date.now() - base : 0;
  const paused = trip.pausedMs + (trip.state === "paused" ? d : 0);
  return { elapsed: trip.elapsedMs + d, paused, active: trip.elapsedMs + d - paused };
}
