// Catching "cancel in the app, I will drive you directly": who cancels after a driver was given, and when the driver sees the number.
export const WATCH_DAYS = 90;
export const WATCH_AT = 2;
export const FLAG_AT = 3;
/** The English cancel reason a customer picks when the driver asked for a direct deal. Same text as in en.json. */
export const DRIVER_ASKED = "Driver asked me to cancel / come directly";

/**
 * Hours before the trip when the driver sees the number: what the admin set (1 by default),
 * but never later than the time the driver may already start the trip.
 */
export const contactHours = (trip?: { startEarlyHours?: number; contactHours?: number }) => Math.max(trip?.contactHours ?? 1, trip?.startEarlyHours ?? 1);

/** "30 minutes", "1 hour", "2 hours" */
export function hoursText(hours: number, lang: "en" | "ta" = "en"): string {
  const mins = Math.round(hours * 60);
  if (mins % 60) return lang === "ta" ? `${mins} நிமிடம்` : `${mins} minutes`;
  const h = mins / 60;
  return lang === "ta" ? `${h} மணி நேரம்` : `${h} hour${h === 1 ? "" : "s"}`;
}

export interface CancelRow { driver_id: number; cancel_reason: string | null; user_mobile: string | null }
export interface CancelRecord {
  /** cancelled by the customer after this driver was assigned */
  count: number;
  /** of those, how many said the driver asked for it */
  asked: number;
  /** the same customer cancelled with this driver more than once */
  repeat: boolean;
}

/** `reasons` = what customers can pick. Cancellations by the office have other text and are not the driver's doing. */
export function cancelRecords(rows: CancelRow[], reasons: string[]): Map<number, CancelRecord> {
  const out = new Map<number, CancelRecord>();
  const pairs = new Set<string>();
  for (const r of rows) {
    if (!r.cancel_reason || !reasons.includes(r.cancel_reason)) continue;
    const rec = out.get(r.driver_id) ?? { count: 0, asked: 0, repeat: false };
    rec.count++;
    if (r.cancel_reason === DRIVER_ASKED) rec.asked++;
    const pair = `${r.driver_id}|${r.user_mobile}`;
    if (r.user_mobile && pairs.has(pair)) rec.repeat = true;
    pairs.add(pair);
    out.set(r.driver_id, rec);
  }
  return out;
}

export const onWatch = (r: CancelRecord) => r.count >= WATCH_AT || r.asked > 0 || r.repeat;

/** From when the driver may see the customer's number: `hours` before, or earlier if the trip may already be started. */
export const contactFromMs = (startMs: number, canStartMs: number, hours = 1) => Math.min(startMs - hours * 3600000, canStartMs || startMs);
export const contactOpen = (status: string, fromMs: number, nowMs: number) => status === "ongoing" || (status === "assigned" && nowMs >= fromMs);
