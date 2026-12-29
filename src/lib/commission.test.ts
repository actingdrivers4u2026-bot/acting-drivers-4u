import { test } from "node:test";
import assert from "node:assert/strict";
import { commissionFor, DEFAULT_RULES, duesOf, parseRules, ledger } from "./commission.ts";
import { autoEligible, blocked, licenceExpired, rankDrivers, type Candidate } from "./assign.ts";
import { NO_STATS } from "./driverScore.ts";

test("the first rides are free and the bus ticket is left out", () => {
  const lines = [{ key: "bkHours", amount: 800 }, { key: "bus", amount: 200 }];
  assert.equal(commissionFor(DEFAULT_RULES, 1000, lines, 1), 0);
  assert.equal(commissionFor(DEFAULT_RULES, 1000, lines, 2), 80);
});

test("blocked at five unpaid trips or at the amount; money covers the oldest first", () => {
  assert.equal(duesOf(DEFAULT_RULES, [50, 50, 50, 50], 0).blocked, false);
  assert.equal(duesOf(DEFAULT_RULES, [50, 50, 50, 50, 50], 0).blocked, true);
  assert.equal(duesOf(DEFAULT_RULES, [1200], 0).blocked, true);
  assert.deepEqual(duesOf(DEFAULT_RULES, [100, 100, 100], 150), { due: 150, trips: 2, blocked: false });
  assert.deepEqual(duesOf(DEFAULT_RULES, [100, 100], 200), { due: 0, trips: 0, blocked: false });
  assert.equal(parseRules({ ...DEFAULT_RULES, pct: 90 }), null);
});

test("a driver who owes commission comes after the others and is never picked automatically", () => {
  const c = (name: string, more: Partial<Candidate>) => ({ name, requested: false, conflict: null, fit: { district: true, woman: true, hill: true, gear: true }, near: { level: "distance", km: 2 }, cancels: 0, stats: NO_STATS, dues: { due: 0, trips: 0, blocked: false }, closeness: 0, ...more });
  const owes = c("owes", { requested: true, dues: { due: 500, trips: 5, blocked: true } });
  const busy = c("busy", { conflict: {} });
  const far = c("far", { near: { level: "distance", km: 30 } });
  assert.deepEqual(rankDrivers([busy, owes, far], (x) => x).map((x) => x.name), ["far", "owes", "busy"]);
  assert.equal(autoEligible(owes), false);
  assert.equal(autoEligible(far), true);
});

test("an expired licence stops a driver from being given a trip", () => {
  assert.equal(licenceExpired("2027-01-10", "2027-01-05", "2027-01-10"), false); // valid on its last day
  assert.equal(licenceExpired("2027-01-10", "2027-01-05", "2027-01-11"), true); // runs out during the trip
  assert.equal(licenceExpired("2027-01-01", "2027-01-05", "2027-01-01"), true);
  assert.equal(licenceExpired(null, "2027-01-05", "2027-01-05"), false);
  assert.equal(blocked({ conflict: null, fit: { district: true, woman: true, hill: true, gear: true }, licenceExpired: true } as Candidate), true);
});

test("money received covers the oldest trip first, trip by trip", () => {
  const c = (ref: string) => ({ ref, date: "2027-01-01", total: 1000, commission: 100 });
  assert.deepEqual(ledger([c("A"), c("B"), c("C")], 150).map((x) => [x.paid, x.remaining]), [[100, 0], [50, 50], [0, 100]]);
});
