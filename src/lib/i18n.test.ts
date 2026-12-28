import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeTranslator, type Dicts } from "./i18n.ts";
import { earliestStart, isBeforeEarliest } from "./time.ts";
import { quote, type PricingConfig } from "./pricing/engine.ts";

const rd = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = rd("../data/pricing.json") as PricingConfig;
const dicts: Dicts = { en: rd("../data/i18n/en.json"), ta: rd("../data/i18n/ta.json") };

test("placeholders are filled with config values", () => {
  const { t } = makeTranslator(cfg, dicts, "en");
  assert.equal(t("bkHours", { n: 4, rate: 120 }), "4 hours × ₹120");
  assert.equal(t("bkNight", { n: 3, rate: 25 }), "Night charge: 3 hours × ₹25");
  assert.equal(t("bkDays", { n: 1, rate: 1200 }), "1 day × ₹1,200");
  assert.match(t("r1"), /4 to 8 hours: ₹120/);
});

test("tamil uses its own text and falls back to english", () => {
  const ta = makeTranslator(cfg, dicts, "ta");
  assert.match(ta.t("bkHours", { n: 4, rate: 120 }), /மணி/);
  assert.equal(ta.t("noSuchKey"), "noSuchKey");
});

test("no unresolved placeholders in any quote line", () => {
  for (const lang of ["en", "ta"]) {
    const { t } = makeTranslator(cfg, dicts, lang);
    for (const kind of ["Hourly", "Day", "Hill"] as const) {
      for (const trip of ["Round", "Single"] as const) {
        const r = quote(cfg, { kind, trip, date: "2027-06-01", time: "23:00", hours: 4, endDate: "2027-06-03", endTime: "23:30" })!;
        for (const l of [...r.lines, ...r.notes]) {
          const tk = (l as { textKey?: string }).textKey;
          const s = t(l.key, l.params) + (tk ? t(tk) : "");
          assert.doesNotMatch(s, /\{\w+\}/, `${lang} ${kind} ${trip} ${l.key}: ${s}`);
        }
      }
    }
  }
});

test("terms list has no unresolved placeholders", () => {
  for (const lang of ["en", "ta"]) {
    const { list } = makeTranslator(cfg, dicts, lang);
    for (const s of [...list("terms"), ...list("pkExtra")]) assert.doesNotMatch(s, /\{\w+\}/, s);
  }
});

test("both languages have the same keys", () => {
  assert.deepEqual(Object.keys(dicts.en).sort(), Object.keys(dicts.ta).sort());
});

test("earliest start uses India time and a 2 hour lead", () => {
  const two = { ...cfg, leadHours: 2 };
  const now = Date.UTC(2027, 5, 1, 4, 1); // 04:01 UTC = 09:31 IST
  assert.deepEqual(earliestStart(two, now), { date: "2027-06-01", time: "11:35" });
  assert.equal(isBeforeEarliest(two, "2027-06-01", "11:30", now), true);
  assert.equal(isBeforeEarliest(two, "2027-06-01", "11:35", now), false);
});