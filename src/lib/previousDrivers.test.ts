import { test } from "node:test";
import assert from "node:assert/strict";
import { groupPrevious, type PrevRow } from "./previousDrivers.ts";

const d = (id: number, name: string, status = "approved", w = false) => ({ id, name, is_woman: w, status });
const rows: PrevRow[] = [
  { ref: "AD000001", start_date: "2027-01-05", driver_id: 1, drivers: d(1, "Murugan") },
  { ref: "AD000002", start_date: "2027-03-01", driver_id: 2, drivers: d(2, "Priya", "approved", true) },
  { ref: "AD000003", start_date: "2027-04-10", driver_id: 1, drivers: d(1, "Murugan") },
  { ref: "AD000004", start_date: "2027-05-01", driver_id: 3, drivers: d(3, "Suresh", "suspended") },
  { ref: "AD000005", start_date: "2027-05-02", driver_id: null, drivers: null },
];

test("one entry per driver, most trips first, latest trip remembered", () => {
  const g = groupPrevious(rows);
  assert.deepEqual(g.map((x) => [x.id, x.trips, x.lastRef]), [[1, 2, "AD000003"], [2, 1, "AD000002"]]);
  assert.equal(g[1].isWoman, true);
});
test("suspended drivers and trips without a driver are not offered", () => {
  assert.ok(!groupPrevious(rows).some((x) => x.id === 3));
  assert.deepEqual(groupPrevious([]), []);
});
test("same number of trips: the more recent driver is first", () => {
  const g = groupPrevious([
    { ref: "AD000001", start_date: "2027-01-01", driver_id: 1, drivers: d(1, "A") },
    { ref: "AD000002", start_date: "2027-02-01", driver_id: 2, drivers: d(2, "B") },
  ]);
  assert.deepEqual(g.map((x) => x.id), [2, 1]);
});
