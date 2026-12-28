import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeByName, PLACE_RE, searchNames, soundKey } from "./placeSearch.ts";

test("names starting with the typed text come first", () => {
  const list = ["Anna Nagar", "KK Nagar", "Nagalkeni", "Porur"];
  assert.deepEqual(searchNames(list, "nag", (x) => x), ["Nagalkeni", "Anna Nagar", "KK Nagar"]);
  assert.deepEqual(searchNames(list, "", (x) => x, 2), ["Anna Nagar", "KK Nagar"]);
});

test("the first list wins for the same name", () => {
  assert.deepEqual(mergeByName([{ name: "Porur", n: 1 }], [{ name: "porur", n: 2 }, { name: "Adyar", n: 3 }]).map((x) => x.n), [1, 3]);
});

test("place names", () => {
  assert.ok(PLACE_RE.test("24 Paraganas North") && PLACE_RE.test("Aurangabad (Bihar)"));
  assert.ok(!PLACE_RE.test("x") && !PLACE_RE.test("<b>"));
});

test("other spellings of the same name are found", () => {
  const list = ["Avadi", "Poonamallee", "Pazhavanthangal", "Thiruvanmiyur", "Velachery", "Anna Nagar"];
  for (const [typed, name] of [["aavadi", "Avadi"], ["avady", "Avadi"], ["punamalli", "Poonamallee"], ["palavanthangal", "Pazhavanthangal"], ["tiruvanmiur", "Thiruvanmiyur"], ["velacheri", "Velachery"], ["annanagar", "Anna Nagar"]])
    assert.equal(searchNames(list, typed, (x) => x)[0], name, typed);
  assert.notEqual(soundKey("Phase II"), soundKey("Phase I"));
  assert.notEqual(soundKey("Sector 11"), soundKey("Sector 1"));
});
