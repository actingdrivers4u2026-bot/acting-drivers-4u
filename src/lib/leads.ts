// Customers who looked but have not booked, for the office to call. Pure rules.
// One row per mobile in the settings table (key "lead_<mobile>"), so no database change is needed.

export const STAGES = ["form", "price", "review"] as const;
export type Stage = (typeof STAGES)[number];

export interface Lead {
  at: string;
  stage: Stage;
  checks: number;
  kind?: string;
  date?: string;
  time?: string;
  from?: string;
  to?: string;
  total?: number;
  /** when the office last called; a later check brings the person back to the list */
  calledAt?: string;
}

/** Older rows are not listed. */
export const LEAD_DAYS = 14;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) || undefined : undefined);

/** The row after one more check. A further-along look from the same day is not replaced by a slighter one. */
export function mergeLead(old: Lead | null, input: Record<string, unknown>, now: string): Lead | null {
  const stage = STAGES.find((s) => s === input.stage);
  if (!stage) return null;
  const total = typeof input.total === "number" && input.total > 0 && input.total < 1e7 ? Math.round(input.total) : undefined;
  const next: Lead = { at: now, stage, checks: 1, kind: text(input.kind, 10), date: text(input.date, 10), time: text(input.time, 5), from: text(input.from, 200), to: text(input.to, 200), total };
  if (!old || (old.calledAt && old.calledAt >= old.at)) return next;
  const keep = old.at.slice(0, 10) === now.slice(0, 10) && STAGES.indexOf(old.stage) > STAGES.indexOf(stage);
  return keep ? { ...old, at: now, checks: old.checks + 1 } : { ...next, checks: old.checks + 1 };
}

export const waiting = (l: Lead, now: number) => now - Date.parse(l.at) < LEAD_DAYS * 86400000 && !(l.calledAt && l.calledAt >= l.at);
