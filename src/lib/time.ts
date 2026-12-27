import type { PricingConfig } from "./pricing/engine";

const FIVE_MIN = 5 * 60000;

/**
 * The lead time is not checked to the exact minute, because filling in and confirming takes a while.
 * The form allows 5 minutes less and the final save 10, so a time the form accepted still saves a few minutes later.
 */
export const FORM_GRACE_MIN = 5;
export const SAVE_GRACE_MIN = 10;

/** Earliest allowed start (now + lead hours, rounded up to 5 minutes), in the business time zone. */
export function earliestStart(cfg: PricingConfig, nowMs: number = Date.now()) {
  const naive = nowMs + cfg.business.timezoneOffsetMinutes * 60000 + cfg.leadHours * 3600000;
  const iso = new Date(Math.ceil(naive / FIVE_MIN) * FIVE_MIN).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** Today's date in the business time zone. */
export function todayLocal(cfg: PricingConfig, nowMs: number = Date.now()): string {
  return new Date(nowMs + cfg.business.timezoneOffsetMinutes * 60000).toISOString().slice(0, 10);
}

export function isBeforeEarliest(cfg: PricingConfig, date: string, time: string, nowMs: number = Date.now(), graceMin = 0) {
  const e = earliestStart(cfg, nowMs - graceMin * 60000);
  return date < e.date || (date === e.date && time < e.time);
}

/** Current time (plus optional hours) as naive local parts, rounded to 5 minutes. */
export function localNow(cfg: PricingConfig, plusHours = 0, nowMs: number = Date.now()) {
  const naive = nowMs + cfg.business.timezoneOffsetMinutes * 60000 + plusHours * 3600000;
  const iso = new Date(Math.round(naive / FIVE_MIN) * FIVE_MIN).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}
