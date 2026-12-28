// Run with: npm test   (Node 22+ runs TypeScript directly, no extra tools)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  quote,
  calculateActual,
  validateQuoteInput,
  type PricingConfig,
  type QuoteInput,
} from "./engine.ts";

const cfg = JSON.parse(
  readFileSync(new URL("../../data/pricing.json", import.meta.url), "utf8"),
) as PricingConfig;

const q = (o: Partial<QuoteInput>) =>
  quote(cfg, { kind: "Hourly", trip: "Round", date: "2027-06-01", time: "09:00", hours: 4, ...o })!;

test("hourly round trip uses slab rate", () => {
  assert.equal(q({ hours: 4 }).total, 480);
  assert.equal(q({ hours: 8 }).total, 960);
});

test("single trip adds return hours and return ticket fare", () => {
  assert.equal(q({ trip: "Single", hours: 4 }).total, 1160); // 480 + 480 + 4*50
});

test("over 8 billed hours becomes one full day", () => {
  const r = q({ trip: "Single", hours: 5 }); // 10 billed hours
  assert.equal(r.overDay, true);
  assert.equal(r.total, 1200 + 5 * 50);
});

test("night hours are charged only for the overlap", () => {
  const r = q({ time: "21:00", hours: 4 }); // 22:00 to 01:00 = 3 hours
  assert.equal(r.nightHours, 3);
  assert.equal(r.total, 480 + 75);
});

test("multi-day: night charge only when the trip starts at night", () => {
  const base = { kind: "Day" as const, endDate: "2027-06-03" };
  // back half an hour past the start time on the third day: three full days
  const q3 = (time: string) => q({ ...base, time, endTime: `${time.slice(0, 2)}:30` });
  assert.equal(q3("09:00").total, 3600);
  assert.equal(q3("21:00").total, 3600);
  assert.equal(q3("23:00").total, 3775); // 11pm to 6am = 7h
  assert.equal(q3("02:00").total, 3700); // 2am to 6am = 4h
});

test("hill station per day price", () => {
  const base = { kind: "Hill" as const, endDate: "2027-06-03" };
  assert.equal(q({ ...base, time: "09:00", endTime: "09:30" }).total, 4500);
  assert.equal(q({ ...base, time: "23:00", endTime: "23:30" }).total, 4675);
});

test("single day multi-day booking is one day", () => {
  assert.equal(q({ kind: "Day", time: "09:00", endDate: "2027-06-01", endTime: "20:00" }).days, 1);
});

test("multi-day without end date is incomplete", () => {
  assert.equal(quote(cfg, { kind: "Day", trip: "Round", date: "2027-06-01", time: "09:00" }), null);
});

test("lines add up to the total", () => {
  const r = q({ trip: "Single", hours: 4, time: "21:00" });
  const s = r.lines.reduce((t, l) => t + (l.amount ?? 0), 0);
  assert.equal(r.total, s);
});

test("validation", () => {
  assert.equal(validateQuoteInput(cfg, { kind: "Hourly", trip: "Round", date: "2027-06-01", time: "09:00", hours: 2 }), "HOURS_OUT_OF_RANGE");
  assert.equal(validateQuoteInput(cfg, { kind: "Hourly", trip: "Round", date: "2027-06-01", time: "09:00", hours: 9 }), "HOURS_OUT_OF_RANGE");
  assert.equal(validateQuoteInput(cfg, { kind: "Day", trip: "Round", date: "2027-06-05", time: "09:00", endDate: "2027-06-01" }), "END_BEFORE_START");
  assert.equal(validateQuoteInput(cfg, { kind: "Hourly", trip: "Round", date: "2027-06-01", time: "09:00", hours: 4 }), null);
});

const act = (o: object) =>
  calculateActual(cfg, {
    kind: "Hourly",
    trip: "Round",
    startDate: "2027-06-01",
    startTime: "09:00",
    endDate: "2027-06-01",
    endTime: "12:20",
    ...o,
  });

test("actual: 3h20 is billed as the 4 hour minimum", () => {
  const r = act({});
  assert.equal(r.error, undefined);
  if (!r.error) {
    assert.equal(r.total, 480);
    assert.equal(r.billedHours, 4);
  }
});

test("actual: half hour steps round up, after the free minutes", () => {
  const r = act({ endTime: "13:50" }); // 4h50 -> 5h
  if (!r.error) assert.equal(r.total, 5 * 120);
  const g = act({ endTime: "13:10" }); // 10 minutes over is free
  if (!g.error) assert.equal(g.total, 4 * 120);
});

test("actual: single trip with real bus fare replaces the estimate", () => {
  const r = act({ trip: "Single", actualBus: 100 });
  if (!r.error) assert.equal(r.total, 480 + 480 + 100);
});

test("actual: single trip without bus fare uses the estimate", () => {
  const r = act({ trip: "Single" });
  if (!r.error) assert.equal(r.total, 480 + 480 + 4 * 50);
});

test("actual: custom charges are added", () => {
  const r = act({ trip: "Single", actualBus: 100, extras: [{ title: "Waiting", amount: 80 }, { title: "Tips", amount: 0 }] });
  if (!r.error) {
    assert.equal(r.total, 1140);
    assert.equal(r.lines.filter((l) => l.key === "custom").length, 1);
  }
});

test("actual: hill 3 days with 2 extra hours", () => {
  const r = act({ kind: "Hill", endDate: "2027-06-03", endTime: "18:00", extraHours: 2 });
  if (!r.error) assert.equal(r.total, 4500 + 2 * 150);
});

test("actual: end before start is an error", () => {
  assert.equal(act({ endTime: "08:00" }).error, "END_BEFORE_START");
});

test("no jump just past the last slab", () => {
  const r = act({ endTime: "17:30" }); // 8h30
  if (!r.error) assert.equal(r.total, 8.5 * 120);
});

test("an hourly trip bills the hours used, not the hours booked", () => {
  const r = act({ endTime: "12:00" }); // 3 hours
  if (!r.error) assert.equal(r.billedHours, cfg.hourly.minHours); // 3 hours used, below the minimum booking
});

test("multi-day by the clock: 24 hours is a day", () => {
  const two = { kind: "Day", startTime: "18:00", endDate: "2027-06-02", bookedDays: 2 } as const;
  const early = act({ ...two, endTime: "12:00" }); // 18 hours
  const late = act({ ...two, endTime: "18:00" }); // 24 hours
  if (!early.error && !late.error) {
    assert.equal(early.total, cfg.fullDay.price + 6 * cfg.fullDay.extraHourRate + 8 * cfg.night.perHour);
    assert.equal(late.total, 2 * cfg.fullDay.price);
  }
  const back = { kind: "Day", trip: "Round", date: "2027-06-01", time: "18:00", endDate: "2027-06-02" } as const;
  const q = quote(cfg, { ...back, endTime: "12:00" });
  assert.equal(q?.days, 1);
  assert.equal(q?.total, cfg.fullDay.price + 6 * cfg.fullDay.extraHourRate + 8 * cfg.night.perHour);
  assert.equal(q?.returnTime, "12:00");
  assert.equal(quote(cfg, { ...back, endTime: "18:00" })?.total, 2 * cfg.fullDay.price);
  // no return time: every date is a full day
  assert.equal(validateQuoteInput(cfg, back), null);
  assert.equal(quote(cfg, back)?.total, 2 * cfg.fullDay.price);
  assert.equal(quote(cfg, back)?.returnTime, undefined);
});
