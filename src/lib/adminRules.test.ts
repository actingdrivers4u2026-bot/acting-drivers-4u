import test from "node:test";
import assert from "node:assert/strict";
import { driverConflict, bookingWindow, type WindowBooking } from "./adminRules.ts";
import type { PricingConfig } from "./pricing/engine.ts";

const cfg = { business: { timezoneOffsetMinutes: 330 } } as unknown as PricingConfig;
const hb = (ref: string, status: string, date: string, time: string, hours = 4): WindowBooking =>
  ({ ref, status, kind: "Hourly", start_date: date, start_time: time, end_date: null, hours });
const now = Date.parse("2027-06-02T04:30:00Z"); // 10:00 India

test("hourly window includes a 1 hour buffer", () => {
  const [s, e] = bookingWindow(cfg, hb("A", "assigned", "2027-06-02", "10:00", 4));
  assert.equal((e - s) / 3600000, 5);
});
test("overlapping assigned trip blocks", () => {
  const c = driverConflict(cfg, hb("N", "new", "2027-06-02", "12:00"), [hb("A", "assigned", "2027-06-02", "10:00")], now);
  assert.equal(c?.reason, "overlap");
});
test("a later trip the same day is fine", () => {
  assert.equal(driverConflict(cfg, hb("N", "new", "2027-06-02", "16:00"), [hb("A", "assigned", "2027-06-02", "10:00")], now), null);
});
test("trip on another day is fine", () => {
  assert.equal(driverConflict(cfg, hb("N", "new", "2027-06-03", "10:00"), [hb("A", "assigned", "2027-06-02", "10:00")], now), null);
});
test("running trip blocks even past its planned end", () => {
  const late = Date.parse("2027-06-02T11:30:00Z"); // 17:00 India, trip planned to end 14:00
  const c = driverConflict(cfg, hb("N", "new", "2027-06-02", "17:30"), [hb("A", "ongoing", "2027-06-02", "10:00")], late);
  assert.equal(c?.reason, "ongoing");
});
test("the booking itself does not conflict with itself (reassign)", () => {
  assert.equal(driverConflict(cfg, hb("A", "assigned", "2027-06-02", "10:00"), [hb("A", "assigned", "2027-06-02", "10:00")], now), null);
});
test("multi-day trip blocks every day in range", () => {
  const day: WindowBooking = { ref: "D", status: "assigned", kind: "Day", start_date: "2027-06-02", start_time: "09:00", end_date: "2027-06-04", hours: null };
  assert.equal(driverConflict(cfg, hb("N", "new", "2027-06-03", "08:00"), [day], now)?.reason, "overlap");
  assert.equal(driverConflict(cfg, hb("N", "new", "2027-06-05", "08:00"), [day], now), null);
});
test("cancelled and completed trips are ignored", () => {
  assert.equal(driverConflict(cfg, hb("N", "new", "2027-06-02", "10:00"), [hb("A", "completed", "2027-06-02", "10:00"), hb("B", "cancelled", "2027-06-02", "10:00")], now), null);
});
