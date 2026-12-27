import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cancelInfo } from "./cancel.ts";
import type { PricingConfig } from "./pricing/engine.ts";

const cfg = JSON.parse(readFileSync(new URL("../data/pricing.json", import.meta.url), "utf8")) as PricingConfig;
const now = Date.UTC(2027, 5, 1, 4, 0); // 09:30 IST

test("free when more than 2 hours before start", () => {
  assert.deepEqual(cancelInfo(cfg, "2027-06-01", "12:00", now).fee, 0);
});
test("exactly 2 hours is still free", () => {
  assert.equal(cancelInfo(cfg, "2027-06-01", "11:30", now).free, true);
});
test("fee when under 2 hours or already started", () => {
  assert.equal(cancelInfo(cfg, "2027-06-01", "11:00", now).fee, 100);
  assert.equal(cancelInfo(cfg, "2027-06-01", "08:00", now).fee, 100);
});
