import type { StoredBooking } from "./db.ts";
import { tripTimes } from "./trip.ts";

/** What the apps need to draw a trip. Times come from the server clock, never from the phone. */
export function tripView(b: StoredBooking, nowMs: number = Date.now()) {
  const t = tripTimes(b, nowMs);
  return {
    state: t.state,
    startedAt: b.trip_started_at,
    elapsedMs: t.elapsedMs,
    pausedMs: t.pausedMs,
    activeMs: t.activeMs,
    serverNow: nowMs,
    final:
      b.status === "completed" && b.final_total != null
        ? { total: b.final_total, lines: b.final_quote?.lines ?? [], paidMethod: b.paid_method, paid: !!b.paid_at }
        : null,
  };
}
