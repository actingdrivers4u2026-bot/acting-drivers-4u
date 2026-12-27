import type { PricingConfig } from "./pricing/engine.ts";
import { scheduledStartMs } from "./trip.ts";

export interface WindowBooking {
  ref: string;
  status: string;
  kind: string;
  start_date: string;
  start_time: string;
  end_date: string | null;
  hours: number | null;
}

const H = 3600000;
const BUFFER_H = 1; // travel time between two trips

/** When the driver is tied up for a booking: [start, end] as real instants. */
export function bookingWindow(cfg: PricingConfig, b: WindowBooking): [number, number] {
  const start = scheduledStartMs(cfg, b.start_date, b.start_time.slice(0, 5));
  let end: number;
  if (b.kind === "Hourly") {
    end = start + Math.max(b.hours ?? 4, 4) * H;
  } else if (b.end_date && b.end_date >= b.start_date) {
    end = scheduledStartMs(cfg, b.end_date, "23:59");
  } else {
    end = start + 12 * H;
  }
  return [start, end + BUFFER_H * H];
}

export interface Conflict {
  ref: string;
  status: string;
  reason: "ongoing" | "overlap";
}

/**
 * Why this driver cannot take `target`, or null when free.
 * A trip that is running blocks the driver until it ends, even if it runs past its planned time.
 */
export function driverConflict(cfg: PricingConfig, target: WindowBooking, others: WindowBooking[], nowMs: number): Conflict | null {
  const [s, e] = bookingWindow(cfg, target);
  for (const o of others) {
    if (o.ref === target.ref) continue;
    if (o.status !== "assigned" && o.status !== "ongoing") continue;
    const [os, oe] = bookingWindow(cfg, o);
    if (o.status === "ongoing") {
      if (s < Math.max(oe, nowMs + BUFFER_H * H)) return { ref: o.ref, status: o.status, reason: "ongoing" };
      continue;
    }
    if (s < oe && os < e) return { ref: o.ref, status: o.status, reason: "overlap" };
  }
  return null;
}
