import test from "node:test";
import assert from "node:assert/strict";
import { countPeople } from "./people.ts";

test("admins are not counted and drivers are not customers", () => {
  // 1 is the super admin, 2 a registered driver, 3 a driver who has not submitted, 4 and 5 customers.
  assert.deepEqual(countPeople(["1", "2", "3", "4", "5"], ["2"], ["3", "2"], ["1"]), { customers: 2, drivers: 2, notSubmitted: 1 });
});

test("an admin who is also in the driver lists stays out of both", () => {
  assert.deepEqual(countPeople(["1"], ["1"], ["1"], ["1"]), { customers: 0, drivers: 0, notSubmitted: 0 });
});
