import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeLead, waiting, type Lead } from "./leads.ts";

const t = (h: number) => `2027-01-10T${String(h).padStart(2, "0")}:00:00.000Z`;

test("a slighter look the same day keeps the further one, and counts", () => {
  const review = mergeLead(null, { stage: "review", from: "Porur", total: 400 }, t(1))!;
  const again = mergeLead(review, { stage: "form" }, t(2))!;
  assert.equal(again.stage, "review");
  assert.equal(again.from, "Porur");
  assert.equal(again.checks, 2);
  assert.equal(again.at, t(2));
});

test("called people leave the list until they check again", () => {
  const called: Lead = { at: t(1), stage: "price", checks: 3, calledAt: t(2) };
  assert.equal(waiting(called, Date.parse(t(3))), false);
  const back = mergeLead(called, { stage: "form" }, t(4))!;
  assert.equal(back.checks, 1);
  assert.equal(waiting(back, Date.parse(t(5))), true);
  assert.equal(mergeLead(null, { stage: "nonsense" }, t(1)), null);
});
