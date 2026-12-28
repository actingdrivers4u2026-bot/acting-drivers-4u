// Which driver to offer first: near ones in the same distance group are ordered by how reliable they have been.
export interface DriverStats {
  ratingSum: number;
  ratings: number;
  /** completed trips, last 90 days */
  done: number;
  /** trips given from 7 days ago onwards, upcoming ones included */
  week: number;
}

export const NO_STATS: DriverStats = { ratingSum: 0, ratings: 0, done: 0, week: 0 };

// A new driver is judged as if already rated 3.5 by three people, so that one bad or good rating does not decide everything.
const PRIOR_RATING = 3.5;
const PRIOR_N = 3;
// Likewise five imagined good trips: one cancellation out of one trip is not "100% cancelled".
const PRIOR_TRIPS = 5;

/** Out of 100: rating 40, trips not cancelled 35, experience in the app 15, a turn for those with few trips this week 10. */
export function driverScore(s: DriverStats, cancels: number): number {
  const rating = (s.ratingSum + PRIOR_RATING * PRIOR_N) / (s.ratings + PRIOR_N);
  const kept = 1 - cancels / (s.done + cancels + PRIOR_TRIPS);
  return Math.round(40 * (rating / 5) + 35 * kept + 15 * Math.min(1, s.done / 30) + 10 * Math.max(0, 1 - s.week / 5));
}

/** 0 = up to 5 km, 1 = up to 15 km, 2 = farther. Without a map distance the address decides. */
export function distanceBand(n: { level: string; km: number | null }): number {
  if (n.km !== null) return n.km <= 5 ? 0 : n.km <= 15 ? 1 : 2;
  return n.level === "pincode" ? 0 : n.level === "city" || n.level === "district" ? 1 : 2;
}

/** Sorts by the first number that differs. */
export function byKeys(a: number[], b: number[]) {
  const i = a.findIndex((x, n) => x !== b[n]);
  return i < 0 ? 0 : a[i] - b[i];
}
