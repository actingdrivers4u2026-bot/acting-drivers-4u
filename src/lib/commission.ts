// What a driver owes the company. Pure functions.
export interface CommissionRules {
  /** percent of the bill */
  pct: number;
  /** a driver's first trips that are not charged */
  freeRides: number;
  /** at this many unpaid trips, or this much money, no new trips are given */
  maxTrips: number;
  maxAmount: number;
}

export const DEFAULT_RULES: CommissionRules = { pct: 10, freeRides: 2, maxTrips: 5, maxAmount: 1000 };

export function parseRules(input: unknown): CommissionRules | null {
  const i = (input ?? {}) as Record<string, unknown>;
  const num = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null);
  const pct = num(i.pct, 0, 50);
  const freeRides = num(i.freeRides, 0, 100);
  const maxTrips = num(i.maxTrips, 1, 1000);
  const maxAmount = num(i.maxAmount, 1, 1000000);
  if (pct === null || freeRides === null || maxTrips === null || maxAmount === null) return null;
  return { pct, freeRides: Math.floor(freeRides), maxTrips: Math.floor(maxTrips), maxAmount };
}

/** The return bus ticket is the driver's own expense, so no commission is taken on it. */
export function commissionFor(rules: CommissionRules, total: number, lines: { key: string; amount?: number }[], completedBefore: number): number {
  if (completedBefore < rules.freeRides) return 0;
  const bus = lines.filter((l) => l.key === "bus" || l.key === "bkBus").reduce((a, l) => a + (l.amount ?? 0), 0);
  return Math.max(0, Math.round(((total - bus) * rules.pct) / 100));
}

export interface Dues {
  due: number;
  /** trips not fully paid; money received covers the oldest trip first */
  trips: number;
  blocked: boolean;
}

/** `charges` oldest first. */
export function duesOf(rules: CommissionRules, charges: number[], paid: number): Dues {
  let left = paid;
  let trips = 0;
  for (const c of charges) {
    if (c <= 0) continue;
    if (left >= c) left -= c;
    else {
      left = 0;
      trips++;
    }
  }
  const due = Math.max(0, Math.round(charges.reduce((a, c) => a + c, 0) - paid));
  return { due, trips, blocked: due > 0 && (trips >= rules.maxTrips || due >= rules.maxAmount) };
}

export const NO_DUES: Dues = { due: 0, trips: 0, blocked: false };

export interface Charge { ref: string; date: string; total: number; commission: number }
export type LedgerTrip = Charge & { paid: number; remaining: number };

/** Each trip's commission with how much of it is paid. `charges` oldest first; money covers the oldest trip first. */
export function ledger(charges: Charge[], paid: number): LedgerTrip[] {
  let left = paid;
  return charges.map((c) => {
    const p = Math.min(left, c.commission);
    left -= p;
    return { ...c, paid: Math.round(p), remaining: Math.round(c.commission - p) };
  });
}
