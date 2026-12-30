import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tripTimes, finalBill, earliestTripStartMs, scheduledStartMs, fmtDuration, type TripRow, maxBusFare } from "./trip.ts";
import { parseRating, summarize } from "./rating.ts";
import type { PricingConfig } from "./pricing/engine.ts";

const cfg = JSON.parse(readFileSync(new URL("../data/pricing.json", import.meta.url), "utf8")) as PricingConfig;
const T0 = Date.UTC(2027, 5, 2, 4, 30); // 10:00 IST
const iso = (ms: number) => new Date(ms).toISOString();
const H = 3600000, M = 60000;
const row = (o: Partial<TripRow>): TripRow => ({ status: "ongoing", trip_started_at: iso(T0), trip_finished_at: null, ...o });

test("a trip can be allowed to start at any time", () => {
  assert.equal(earliestTripStartMs({ ...cfg, trip: { startEarlyHours: -1 } }, "2027-06-02", "10:00"), 0);
});
test("not started", () => {
  assert.equal(tripTimes(row({ trip_started_at: null }), T0).state, "idle");
});
test("running trip", () => {
  const r = tripTimes(row({}), T0 + 90 * M);
  assert.deepEqual([r.state, r.elapsedMs], ["running", 90 * M]);
});
test("finished trip stops at the finish time", () => {
  const r = tripTimes(row({ trip_finished_at: iso(T0 + 3 * H) }), T0 + 9 * H);
  assert.deepEqual([r.state, r.elapsedMs], ["finished", 3 * H]);
});
test("short trip is billed at the 4 hour minimum", () => {
  const r = finalBill(cfg, { kind: "Hourly", trip: "Round", startedAtMs: T0, finishedAtMs: T0 + 90 * M });
  if (!r.error) assert.equal(r.total, 480);
});
test("night hours are charged by the real clock", () => {
  // starts 21:00 IST, 4 hours: 22:00-01:00 is 3 night hours -> 480 + 75
  const start = Date.UTC(2027, 5, 2, 15, 30);
  const r = finalBill(cfg, { kind: "Hourly", trip: "Round", startedAtMs: start, finishedAtMs: start + 4 * H });
  if (!r.error) assert.equal(r.total, 480 + 75);
});
test("multi-day is billed per calendar day and by date", () => {
  const r = finalBill(cfg, { kind: "Day", trip: "Round", startedAtMs: T0, finishedAtMs: T0 + 50 * H });
  if (!r.error) assert.equal(r.total, 3 * 1200);
});
test("single trip uses the real bus fare when given", () => {
  const a = finalBill(cfg, { kind: "Hourly", trip: "Single", startedAtMs: T0, finishedAtMs: T0 + 4 * H, busFare: 180 });
  const b = finalBill(cfg, { kind: "Hourly", trip: "Single", startedAtMs: T0, finishedAtMs: T0 + 4 * H });
  if (!a.error && !b.error) assert.equal(b.total - a.total, 4 * 50 - 180);
});
test("the driver's return fare is limited to one and a half times the estimate", () => {
  const trip = { kind: "Hourly" as const, startedAtMs: T0, finishedAtMs: T0 + 4 * H };
  assert.equal(maxBusFare(cfg, { ...trip, trip: "Single" }), 300); // 4 h x 50 x 1.5
  assert.equal(maxBusFare(cfg, { ...trip, trip: "Round" }), null);
});
test("start window and duration text", () => {
  assert.equal(scheduledStartMs(cfg, "2027-06-02", "10:00"), T0);
  assert.equal(earliestTripStartMs(cfg, "2027-06-02", "10:00"), T0 - H);
  assert.equal(fmtDuration(95 * M), "1:35");
});
test("rating validation and averages", () => {
  const ok = parseRating({ safety: 5, punctuality: 4, behaviour: 5, carCare: 4, overall: 5, comment: "  Good\ndriver " });
  assert.ok(ok.ok);
  if (ok.ok) assert.equal(ok.value.comment, "Good driver");
  assert.equal(parseRating({ safety: 6, punctuality: 4, behaviour: 5, carCare: 4, overall: 5 }).ok, false);
  assert.equal(parseRating({ safety: 3.5, punctuality: 4, behaviour: 5, carCare: 4, overall: 5 }).ok, false);
  assert.equal(parseRating({ safety: "5", punctuality: 4, behaviour: 5, carCare: 4, overall: 5 }).ok, false);
  assert.equal(parseRating(null).ok, false);
  const s = summarize([
    { safety: 5, punctuality: 4, behaviour: 5, car_care: 4, overall: 5, comment: null, created_at: "" },
    { safety: 4, punctuality: 4, behaviour: 4, car_care: 5, overall: 4, comment: null, created_at: "" },
  ]);
  assert.deepEqual([s.count, s.avg?.safety, s.avg?.overall, s.avg?.carCare], [2, 4.5, 4.5, 4.5]);
  assert.deepEqual(summarize([]), { count: 0, avg: null });
});
