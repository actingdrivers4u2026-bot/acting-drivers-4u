import { test } from "node:test";
import assert from "node:assert/strict";
import { activeDistricts, stateMap } from "./states.ts";

test("a switched-off state hides its districts without forgetting them", () => {
  const map = stateMap({ "Tamil Nadu": ["Chennai"], Kerala: ["Idukki"] }, { "New Town": "Goa 2" });
  const on = ["Chennai", "Idukki", "New Town"];
  assert.deepEqual(activeDistricts(on, ["Kerala", "Goa 2"], map), ["Chennai"]);
  assert.deepEqual(activeDistricts(on, [], map), on);
});
