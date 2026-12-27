import { test } from "node:test";
import assert from "node:assert/strict";
import { closeness, haversineKm, nearness } from "./nearby.ts";

test("haversine: Chennai Central to Airport is about 15 km", () => {
  const km = haversineKm(13.0827, 80.2707, 12.9941, 80.1709);
  assert.ok(km > 12 && km < 17, String(km));
});
test("uses coordinates when both sides have them", () => {
  const n = nearness({ lat: 13.0827, lng: 80.2707 }, { lat: 12.9941, lng: 80.1709 });
  assert.equal(n.level, "distance");
  assert.ok((n.km ?? 0) > 12);
});
test("falls back to words: pincode, city, district", () => {
  const driver = { district: "Chennai", city: "Tambaram", pincode: "600045" };
  assert.equal(nearness({ text: "Near Tambaram bus stand, 600045", district: "Chennai" }, driver).level, "pincode");
  assert.equal(nearness({ text: "Tambaram West", district: "Chennai" }, driver).level, "city");
  assert.equal(nearness({ text: "Adyar", district: "Chennai" }, driver).level, "district");
  assert.equal(nearness({ text: "Madurai", district: "Madurai" }, driver).level, "other");
});
test("city match needs a whole word", () => {
  assert.equal(nearness({ text: "Chennaikuppam", district: "x" }, { city: "Chennai" }).level, "other");
});
test("ranking: real distance first, then pincode, city, district", () => {
  const a = closeness({ level: "distance", km: 30 });
  const b = closeness({ level: "pincode", km: null });
  const c = closeness({ level: "city", km: null });
  const d = closeness({ level: "district", km: null });
  const e = closeness({ level: "other", km: null });
  assert.ok(a < b && b < c && c < d && d < e);
});
