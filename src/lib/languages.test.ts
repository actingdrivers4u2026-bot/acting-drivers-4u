import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLanguages, DEFAULT_LANGS } from "./languages.ts";

test("adds Hindi and keeps English on", () => {
  const r = parseLanguages([...DEFAULT_LANGS, { code: "HI", name: "हिन्दी", enabled: true }]);
  assert.equal(r.ok && r.value.length, 3);
  assert.equal(r.ok && r.value[2].code, "hi");
});
test("English cannot be disabled or renamed", () => {
  const r = parseLanguages([{ code: "en", name: "Inglish", enabled: false }, { code: "ta", name: "தமிழ்", enabled: false }]);
  assert.equal(r.ok && r.value[0].enabled, true);
  assert.equal(r.ok && r.value[0].name, "English");
  assert.equal(r.ok && r.value[1].enabled, false);
});
test("rejects missing English, bad codes, duplicates", () => {
  assert.equal(parseLanguages([{ code: "ta", name: "x" }]).ok, false);
  assert.equal(parseLanguages([{ code: "en", name: "e" }, { code: "h1", name: "x" }]).ok, false);
  assert.equal(parseLanguages([{ code: "en", name: "e" }, { code: "en", name: "e" }]).ok, false);
  assert.equal(parseLanguages("x").ok, false);
});
