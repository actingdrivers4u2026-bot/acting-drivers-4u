import test from "node:test";
import assert from "node:assert/strict";
import { findArea, parseAreaLines } from "./areas.ts";
import seed from "../data/areas.json" with { type: "json" };

const A = parseAreaLines("Chennai", "Porur, 13.03, 80.15\nAnna Nagar, 13.08, 80.20\nAnna Nagar West, 13.09, 80.19\nT. Nagar, 13.04, 80.23")!;

test("finds the area written in a place, within its district only", () => {
  assert.equal(findArea(A, "Chennai", "12 Mount Road, Porur")?.name, "Porur");
  assert.equal(findArea(A, "Chennai", "near porur bus stop")?.name, "Porur");
  assert.equal(findArea(A, "Chennai", "T Nagar")?.name, "T. Nagar");
  assert.equal(findArea(A, "Chennai", "Porur Road, Anna Nagar")?.name, "Anna Nagar");
  assert.equal(findArea(A, "Chennai", "3rd St, Anna Nagar West")?.name, "Anna Nagar West");
  assert.equal(findArea(A, "Madurai", "Porur"), null);
  assert.equal(findArea(A, "Chennai", "Poruran street"), null);
});

test("rejects bad area lines", () => {
  for (const bad of ["P", "Porur, 80.15, 13.03", "Porur, 13", "Porur, 13, 80\nporur, 13, 80"]) assert.equal(parseAreaLines("Chennai", bad), null);
  assert.deepEqual(parseAreaLines("Chennai", ""), []);
  // a name without a map position is fine
  assert.deepEqual(parseAreaLines("Chennai", "Porur"), [{ district: "Chennai", name: "Porur" }]);
});

test("the starting list is itself valid", () => {
  const lines = seed.map((a) => `${a.name}, ${a.lat}, ${a.lng}`).join("\n");
  assert.equal(parseAreaLines("Chennai", lines)?.length, seed.length);
});
