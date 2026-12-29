// Who to offer a trip to, best first. The admin screen uses this today; auto assign can take the first `auto` driver.
import { FLAG_AT } from "./cancelWatch.ts";
import type { Dues } from "./commission.ts";
import { byKeys, distanceBand, driverScore, type DriverStats } from "./driverScore.ts";

export interface Candidate {
  requested: boolean;
  conflict: unknown;
  fit: { district: boolean; woman: boolean; hill: boolean; gear: boolean };
  near: { level: string; km: number | null };
  cancels: number;
  stats: DriverStats;
  dues: Dues;
  closeness: number;
  /** the licence runs out before the trip is over */
  licenceExpired?: boolean;
}

/** A licence is valid up to and including its date. A driver with no date on file is not stopped. */
export function licenceExpired(expiry: string | null | undefined, today: string, lastTripDay: string): boolean {
  return !!expiry && expiry < (lastTripDay > today ? lastTripDay : today);
}

/** Cannot be given the trip at all. */
export const blocked = (c: Candidate) => !!c.conflict || !c.fit.woman || !!c.licenceExpired;
/** May be picked without a person deciding: free, allowed, and no commission limit reached. */
export const autoEligible = (c: Candidate) => !blocked(c) && !c.dues.blocked && c.cancels < FLAG_AT;

function sortKey(c: Candidate): number[] {
  return [
    c.requested && !blocked(c) && !c.dues.blocked ? 0 : 1,
    blocked(c) ? 1 : 0,
    c.dues.blocked ? 1 : 0,
    c.cancels >= FLAG_AT ? 1 : 0,
    Object.values(c.fit).filter((x) => !x).length,
    distanceBand(c.near),
    -driverScore(c.stats, c.cancels),
    c.closeness,
  ];
}

export function rankDrivers<T>(list: T[], about: (x: T) => Candidate): T[] {
  return list
    .map((x) => ({ x, key: sortKey(about(x)) }))
    .sort((a, b) => byKeys(a.key, b.key))
    .map((a) => a.x);
}
