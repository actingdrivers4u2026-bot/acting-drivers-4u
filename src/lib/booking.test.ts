import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseBooking, cleanPhone } from "./booking.ts";
import { makeTranslator, type Dicts } from "./i18n.ts";
import { whatsappText, summaryRows } from "./render.ts";
import type { PricingConfig } from "./pricing/engine.ts";

const rd = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = { ...(rd("../data/pricing.json") as PricingConfig), leadHours: 2 }; // the lead-time rules are tested with 2 hours
const dicts: Dicts = { en: rd("../data/i18n/en.json"), ta: rd("../data/i18n/ta.json") };
const now = Date.UTC(2027, 5, 1, 4, 0); // 09:30 IST

const good = {
  kind: "Hourly", trip: "Single", pref: "Woman", date: "2027-06-02", time: "10:00", hours: 4,
  district: "Chennai", from: "Kolapakkam", to: "Chennai Airport", name: "Kali Muthu", mobile: "8248946539",
  car: "Swift", gear: "Manual", lang: "ta", accepted: true,
};

test("valid booking is priced on the server", () => {
  const r = parseBooking(cfg, good, now);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.quote.total, 1160);
});

test("client cannot send its own price", () => {
  const r = parseBooking(cfg, { ...good, total: 1, price: 1 }, now);
  assert.equal(r.ok && r.quote.total, 1160);
});

test("rejects bad input", () => {
  const err = (o: object) => { const r = parseBooking(cfg, { ...good, ...o }, now); return r.ok ? "ok" : r.error; };
  assert.equal(err({ accepted: false }), "TERMS_NOT_ACCEPTED");
  assert.equal(err({ mobile: "12345" }), "INVALID_MOBILE");
  assert.equal(err({ name: "" }), "INVALID_NAME");
  assert.equal(err({ kind: "Taxi" }), "INVALID_KIND");
  assert.equal(err({ hours: 2 }), "HOURS_OUT_OF_RANGE");
  assert.equal(err({ date: "2027-06-01", time: "10:00" }), "TOO_SOON");
  assert.equal(err({ kind: "Day", endDate: "" }), "INVALID_END_DATE");
});

test("2 hour lead: up to 10 minutes less is still saved", () => {
  const at = (time: string) => { const r = parseBooking(cfg, { ...good, date: "2027-06-01", time }, now); return r.ok ? "ok" : r.error; };
  assert.equal(at("11:30"), "ok"); // exactly 2 hours after 09:30
  assert.equal(at("11:20"), "ok"); // 10 minutes less
  assert.equal(at("11:15"), "TOO_SOON");
});

test("district must be on the list", () => {
  const r = parseBooking(cfg, { ...good, district: "Atlantis" }, now, ["Chennai"]);
  assert.equal(r.ok ? "ok" : r.error, "INVALID_DISTRICT");
  assert.equal(parseBooking(cfg, good, now, ["Chennai"]).ok, true);
});

test("control characters are removed from text fields", () => {
  const r = parseBooking(cfg, { ...good, name: "Ka\nli\u0000 Muthu" }, now);
  assert.equal(r.ok && r.value.name, "Ka li  Muthu");
});

test("whatsapp text is complete and in english", () => {
  const r = parseBooking(cfg, good, now);
  assert.ok(r.ok);
  if (!r.ok) return;
  const tr = makeTranslator(cfg, dicts, "en");
  const text = whatsappText(tr, r.value, r.quote, "AD123456");
  assert.match(text, /New booking - Acting Drivers 4U/);
  assert.match(text, /AD123456/);
  assert.match(text, /Woman driver/);
  assert.match(text, /Approx\. price: ₹1,160/);
  assert.doesNotMatch(text, /\{\w+\}/);
});

test("summary rows exist for multi-day trips in tamil", () => {
  const r = parseBooking(cfg, { ...good, kind: "Hill", endDate: "2027-06-04", endTime: "18:00", hours: undefined }, now);
  assert.ok(r.ok);
  if (!r.ok) return;
  const rows = summaryRows(makeTranslator(cfg, dicts, "ta"), r.value, r.quote);
  assert.ok(rows.length >= 10);
  for (const [, v] of rows) assert.doesNotMatch(v, /\{\w+\}/);
});

test("a picked phone number is reduced to 10 digits", () => {
  assert.equal(cleanPhone("+91 98765 43210"), "9876543210");
  assert.equal(cleanPhone("098765-43210"), "9876543210");
  assert.equal(cleanPhone("9123456789"), "9123456789");
});
