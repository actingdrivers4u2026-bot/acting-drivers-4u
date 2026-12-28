import { test } from "node:test";
import assert from "node:assert/strict";
import { byKeys, distanceBand, driverScore, NO_STATS } from "./driverScore.ts";

test("a reliable driver scores above a new one, and cancellations pull the score down", () => {
  const good = { ratingSum: 96, ratings: 20, done: 42, week: 1 };
  assert.ok(driverScore(good, 0) > driverScore(NO_STATS, 0));
  assert.ok(driverScore(NO_STATS, 0) >= 70);
  assert.ok(driverScore({ ...NO_STATS, done: 1 }, 3) < driverScore(NO_STATS, 0));
  assert.ok(driverScore({ ...good, done: 97 }, 3) > driverScore({ ...good, done: 1 }, 3));
  assert.ok(driverScore(good, 0) <= 100);
});

test("distance groups and ordering", () => {
  assert.deepEqual([2, 5, 9, 40].map((km) => distanceBand({ level: "distance", km })), [0, 0, 1, 2]);
  assert.deepEqual(["pincode", "city", "other"].map((level) => distanceBand({ level, km: null })), [0, 1, 2]);
  assert.ok(byKeys([0, 1, -90], [0, 1, -70]) < 0 && byKeys([1, 0], [0, 9]) > 0);
});
