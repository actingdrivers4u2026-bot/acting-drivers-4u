import assert from "node:assert/strict";
import { test } from "node:test";
import { dutyOf } from "./duty.ts";

test("red while a trip runs, green for a coming one, else no dot", () => {
  const b = (status: string, start_date: string) => ({ status, start_date });
  assert.equal(dutyOf([b("assigned", "2027-01-09"), b("ongoing", "2027-01-05")], "2027-01-05"), "trip");
  assert.equal(dutyOf([b("assigned", "2027-01-09")], "2027-01-05"), "upcoming");
  assert.equal(dutyOf([b("assigned", "2027-01-01"), b("completed", "2027-01-09")], "2027-01-05"), null);
  assert.equal(dutyOf([], "2027-01-05"), null);
});
