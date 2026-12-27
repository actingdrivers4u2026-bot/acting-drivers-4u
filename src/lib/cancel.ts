import { toMs, type PricingConfig } from "./pricing/engine.ts";

/** Cancellation fee: free until `freeBeforeHours` before the start, a flat fee after that. */
export function cancelInfo(cfg: PricingConfig, startDate: string, startTime: string, nowMs: number = Date.now()) {
  const nowLocal = nowMs + cfg.business.timezoneOffsetMinutes * 60000;
  const hoursLeft = (toMs(startDate, startTime) - nowLocal) / 3600000;
  const free = hoursLeft >= cfg.cancel.freeBeforeHours;
  return { free, fee: free ? 0 : cfg.cancel.fee, hoursLeft };
}
