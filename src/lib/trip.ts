// Live trip timing and the final bill. Pure functions; the server passes in real timestamps.
// Times in the database are real instants (UTC). The price engine works on India clock times,
// so we shift by the business time zone offset before calling it.

import { calculateActual, toMs, type ActualResult, type PackageKind, type PricingConfig, type TripType } from "./pricing/engine.ts";

export type TripState = "idle" | "running" | "paused" | "finished";

export interface TripRow {
  status: string;
  trip_started_at: string | null;
  trip_paused_ms: number | null;
  trip_pause_started_at: string | null;
  trip_finished_at: string | null;
}

export interface TripTimes {
  state: TripState;
  /** Whole trip, start to now (or to finish) */
  elapsedMs: number;
  pausedMs: number;
  /** elapsed minus paused */
  activeMs: number;
}

const t = (s: string | null) => (s ? Date.parse(s) : NaN);

export function tripTimes(b: TripRow, nowMs: number): TripTimes {
  const start = t(b.trip_started_at);
  if (!Number.isFinite(start)) return { state: "idle", elapsedMs: 0, pausedMs: 0, activeMs: 0 };
  const end = t(b.trip_finished_at);
  const finished = Number.isFinite(end);
  const stop = finished ? end : nowMs;
  const pauseStart = t(b.trip_pause_started_at);
  const openPause = !finished && Number.isFinite(pauseStart) ? Math.max(0, nowMs - pauseStart) : 0;
  const elapsedMs = Math.max(0, stop - start);
  const pausedMs = Math.min(elapsedMs, (b.trip_paused_ms ?? 0) + openPause);
  return {
    state: finished ? "finished" : Number.isFinite(pauseStart) ? "paused" : "running",
    elapsedMs,
    pausedMs,
    activeMs: elapsedMs - pausedMs,
  };
}

/** The scheduled start as a real instant (the booking stores India clock time). */
export function scheduledStartMs(cfg: PricingConfig, date: string, time: string): number {
  return toMs(date, time) - cfg.business.timezoneOffsetMinutes * 60000;
}

export function earliestTripStartMs(cfg: PricingConfig, date: string, time: string): number {
  return scheduledStartMs(cfg, date, time) - (cfg.trip?.startEarlyHours ?? 1) * 3600000;
}

const clock = (cfg: PricingConfig, ms: number) => {
  const iso = new Date(ms + cfg.business.timezoneOffsetMinutes * 60000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
};

export interface FinalInput {
  kind: PackageKind;
  trip: TripType;
  startedAtMs: number;
  finishedAtMs: number;
  pausedMs: number;
  busFare?: number;
  extraHours?: number;
}

/**
 * Final bill. Hourly trips are billed on trip time (paused time is left out unless trip.billPaused).
 * Multi-day and hill trips are billed per calendar day from the real start and finish, so pauses do not change them.
 */
export function finalBill(cfg: PricingConfig, i: FinalInput): ActualResult {
  const startMs = Math.floor(i.startedAtMs / 60000) * 60000;
  const total = Math.max(0, i.finishedAtMs - startMs);
  const billedMs = i.kind === "Hourly" && !cfg.trip?.billPaused ? Math.max(0, total - i.pausedMs) : total;
  const endMs = startMs + Math.ceil(billedMs / 60000) * 60000;
  const a = clock(cfg, startMs);
  const b = clock(cfg, endMs);
  return calculateActual(cfg, {
    kind: i.kind,
    trip: i.trip,
    startDate: a.date,
    startTime: a.time,
    endDate: b.date,
    endTime: b.time,
    actualBus: i.busFare && i.busFare > 0 ? i.busFare : undefined,
    extraHours: i.kind === "Hourly" ? undefined : i.extraHours,
  });
}

export const fmtDuration = (ms: number) => {
  const m = Math.floor(ms / 60000);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};
