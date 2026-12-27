import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tripTimes, finalBill, earliestTripStartMs, scheduledStartMs, fmtDuration, type TripRow } from "./trip.ts";
import { parseRating, summarize } from "./rating.ts";
import type { PricingConfig } from "./pricing/engine.ts";

const cfg = JSON.parse(readFileSync(new URL("../data/pricing.json", import.meta.url), "utf8")) as PricingConfig;
const T0 = Date.UTC(2027, 5, 2, 4, 30); // 10:00 IST
const iso = (ms: number) => new Date(ms).toISOString();
const H = 3600000, M = 60000;
const row = (o: Partial<TripRow>): TripRow => ({ status: "ongoing", trip_started_at: iso(T0), trip_paused_ms: 0, trip_pause_started_at: null, trip_finished_at: null, ...o });

test("not started", () => {
  assert.equal(tripTimes(row({ trip_started_at: null }), T0).state, "idle");
});
test("running trip", () => {
  const r = tripTimes(row({}), T0 + 90 * M);
  assert.deepEqual([r.state, r.elapsedMs, r.pausedMs, r.activeMs], ["running", 90 * M, 0, 90 * M]);
});
test("paused trip keeps counting the pause", () => {
  const r = tripTimes(row({ trip_pause_started_at: iso(T0 + 60 * M) }), T0 + 100 * M);
  assert.equal(r.state, "paused");
  assert.equal(r.pausedMs, 40 * M);
  assert.equal(r.activeMs, 60 * M);
});
test("resumed trip adds earlier pauses", () => {
  const r = tripTimes(row({ trip_paused_ms: 20 * M }), T0 + 100 * M);
  assert.deepEqual([r.state, r.pausedMs, r.activeMs], ["running", 20 * M, 80 * M]);
});
test("finished trip stops at the finish time", () => {
  const r = tripTimes(row({ trip_finished_at: iso(T0 + 3 * H), trip_paused_ms: 30 * M }), T0 + 9 * H);
  assert.deepEqual([r.state, r.elapsedMs, r.activeMs], ["finished", 3 * H, 2.5 * H]);
});
test("hourly bill leaves out paused time", () => {
  // 5h elapsed, 1h paused -> 4h billed -> 4 x 120 = 480
  const r = finalBill(cfg, { kind: "Hourly", trip: "Round", startedAtMs: T0, finishedAtMs: T0 + 5 * H, pausedMs: H });
  assert.ok(!r.error);
  if (!r.error) assert.equal(r.total, 480);
});
test("hourly bill can include paused time when configured", () => {
  const c = { ...cfg, trip: { ...cfg.trip, billPaused: true } };
  const r = finalBill(c, { kind: "Hourly", trip: "Round", startedAtMs: T0, finishedAtMs: T0 + 5 * H, pausedMs: H });
  if (!r.error) assert.equal(r.total, 600);
});
test("short trip is billed at the 4 hour minimum", () => {
  const r = finalBill(cfg, { kind: "Hourly", trip: "Round", startedAtMs: T0, finishedAtMs: T0 + 90 * M, pausedMs: 0 });
  if (!r.error) assert.equal(r.total, 480);
});
test("night hours are charged by the real clock", () => {
  // starts 21:00 IST, 4 hours: 22:00-01:00 is 3 night hours -> 480 + 75
  const start = Date.UTC(2027, 5, 2, 15, 30);
  const r = finalBill(cfg, { kind: "Hourly", trip: "Round", startedAtMs: start, finishedAtMs: start + 4 * H, pausedMs: 0 });
  if (!r.error) assert.equal(r.total, 480 + 75);
});
test("multi-day is billed per calendar day and ignores pauses", () => {
  const r = finalBill(cfg, { kind: "Day", trip: "Round", startedAtMs: T0, finishedAtMs: T0 + 50 * H, pausedMs: 10 * H });
  if (!r.error) assert.equal(r.total, 3 * 1200);
});
test("single trip uses the real bus fare when given", () => {
  const a = finalBill(cfg, { kind: "Hourly", trip: "Single", startedAtMs: T0, finishedAtMs: T0 + 4 * H, pausedMs: 0, busFare: 180 });
  const b = finalBill(cfg, { kind: "Hourly", trip: "Single", startedAtMs: T0, finishedAtMs: T0 + 4 * H, pausedMs: 0 });
  if (!a.error && !b.error) assert.equal(b.total - a.total, 4 * 50 - 180);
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
