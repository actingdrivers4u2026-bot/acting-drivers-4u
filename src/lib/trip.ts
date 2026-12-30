// Live trip timing and the final bill. Pure functions; the server passes in real timestamps.
// Times in the database are real instants (UTC). The price engine works on India clock times,
// so we shift by the business time zone offset before calling it.

import { calculateActual, toMs, type ActualResult, type PackageKind, type PricingConfig, type TripType } from "./pricing/engine.ts";

export type TripState = "idle" | "running" | "finished";

export interface TripRow {
  status: string;
  trip_started_at: string | null;
  trip_finished_at: string | null;
}

export interface TripTimes {
  state: TripState;
  /** Whole trip, start to now (or to finish) */
  elapsedMs: number;
}

const t = (s: string | null) => (s ? Date.parse(s) : NaN);

export function tripTimes(b: TripRow, nowMs: number): TripTimes {
  const start = t(b.trip_started_at);
  if (!Number.isFinite(start)) return { state: "idle", elapsedMs: 0 };
  const end = t(b.trip_finished_at);
  const finished = Number.isFinite(end);
  return { state: finished ? "finished" : "running", elapsedMs: Math.max(0, (finished ? end : nowMs) - start) };
}

/** The scheduled start as a real instant (the booking stores India clock time). */
export function scheduledStartMs(cfg: PricingConfig, date: string, time: string): number {
  return toMs(date, time) - cfg.business.timezoneOffsetMinutes * 60000;
}

/** startEarlyHours = ANY_TIME lets the driver start whenever the trip is assigned. */
export const ANY_TIME = -1;

export function earliestTripStartMs(cfg: PricingConfig, date: string, time: string): number {
  if (cfg.trip?.startEarlyHours === ANY_TIME) return 0;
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
  busFare?: number;
  extraHours?: number;
  bookedDays?: number;
}

/**
 * Final bill. Hourly trips are billed on trip time, start to finish.
 * Multi-day and hill trips are billed per calendar day from the real start and finish.
 */
/**
 * The most a driver may enter as the return fare: one and a half times the estimate. Null when there is no
 * estimate to compare with (round trips, multi-day trips, or the rate set to 0).
 */
export function maxBusFare(cfg: PricingConfig, i: Omit<FinalInput, "busFare">): number | null {
  const estimate = finalBill(cfg, i);
  const line = estimate.error ? undefined : estimate.lines.find((l) => l.key === "bkBus");
  return line?.amount ? Math.ceil(line.amount * 1.5) : null;
}

export function finalBill(cfg: PricingConfig, i: FinalInput): ActualResult {
  const startMs = Math.floor(i.startedAtMs / 60000) * 60000;
  const total = Math.max(0, i.finishedAtMs - startMs);
  const endMs = startMs + Math.ceil(total / 60000) * 60000;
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
    bookedDays: i.bookedDays,
  });
}

export const fmtDuration = (ms: number) => {
  const m = Math.floor(ms / 60000);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};

/** Adds `canStartAt` to the trips that are still waiting to be started. */
export function withStartTime<T extends { status: string; start_date: string; start_time: string }>(cfg: PricingConfig, rows: T[]): (T & { canStartAt?: string })[] {
  return rows.map((r) => (r.status === "assigned" ? { ...r, canStartAt: new Date(earliestTripStartMs(cfg, r.start_date, r.start_time.slice(0, 5))).toISOString() } : r));
}
