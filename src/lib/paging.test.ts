import { test } from "node:test";
import assert from "node:assert/strict";
import { allPages, chunks } from "./paging.ts";
import { cached } from "./cache.ts";

test("reads every page, not only the first thousand", async () => {
  const data = Array.from({ length: 2300 }, (_, i) => i);
  assert.deepEqual(await allPages(async (o, l) => data.slice(o, o + l)), data);
  assert.deepEqual(chunks([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});

test("a kept answer is used until it gets old, and a failure is not kept", async () => {
  let runs = 0;
  const load = async () => ++runs;
  assert.equal(await cached("a", 1000, load, 0), 1);
  assert.equal(await cached("a", 1000, load, 999), 1);
  assert.equal(await cached("a", 1000, load, 1000), 2);
  await assert.rejects(cached("b", 1000, async () => { throw new Error("x"); }, 0));
  assert.equal(await cached("b", 1000, async () => 7, 1), 7);
});
