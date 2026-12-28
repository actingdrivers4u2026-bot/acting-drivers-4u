import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceOrder } from "./voice.ts";

test("the chosen app language first, then the driver's local languages, then English", () => {
  assert.deepEqual(voiceOrder("en", ["English", "Hindi"]), ["hi", "en"]);
  assert.deepEqual(voiceOrder("ta", ["English"]), ["ta", "en"]);
  assert.deepEqual(voiceOrder("ta", ["Hindi", "Tamil"]), ["ta", "hi", "en"]);
  assert.deepEqual(voiceOrder("en", []), ["en"]);
});
