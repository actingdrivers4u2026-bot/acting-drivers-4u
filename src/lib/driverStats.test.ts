import { test } from "node:test";
import assert from "node:assert/strict";
import { driverStats, type StatRow } from "./driverStats.ts";

const row = (o: Partial<StatRow>): StatRow => ({ status: "completed", start_date: "2027-06-10", final_total: 500, paid_at: "x", trip_started_at: "2027-06-10T04:00:00Z", trip_finished_at: "2027-06-10T09:00:00Z", trip_paused_ms: 1800000, ...o });

test("driver stats: this month, all time, upcoming and unpaid", () => {
  const s = driverStats([row({}), row({ start_date: "2027-05-31", paid_at: null }), row({ status: "assigned", final_total: null })], "2027-06-15");
  assert.deepEqual(s.month, { trips: 1, hours: 4.5, billed: 500 });
  assert.deepEqual(s.all, { trips: 2, hours: 9, billed: 1000 });
  assert.equal(s.upcoming, 1);
  assert.equal(s.unpaid, 1);
});
