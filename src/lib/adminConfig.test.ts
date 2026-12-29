import { parseCars } from "./cars.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mergePricing, parseDistricts, parseAdmin, parseTextEdit, parseBusiness } from "./adminConfig.ts";
import { inScope, scopeFilter, type AdminCtx } from "./adminScope.ts";
import type { PricingConfig } from "./pricing/engine.ts";

const cur = JSON.parse(readFileSync(new URL("../data/pricing.json", import.meta.url), "utf8")) as PricingConfig;
const edit = () => JSON.parse(JSON.stringify(cur));

test("unchanged rates are accepted and business details stay", () => {
  const r = mergePricing(cur, edit());
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.value, cur);
});
test("only editable fields are taken", () => {
  const i = edit();
  i.business = { phone: "910000000000" };
  i.extras = [];
  i.fullDay.price = 1300;
  const r = mergePricing(cur, i);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.value.fullDay.price, 1300);
    assert.equal(r.value.business.phone, cur.business.phone);
    assert.deepEqual(r.value.extras, cur.extras);
  }
});
test("bad rates are refused", () => {
  const e = (f: (i: any) => void) => { const i = edit(); f(i); const r = mergePricing(cur, i); return r.ok ? "ok" : r.error; };
  assert.equal(e((i) => (i.slabs = [])), "INVALID_SLABS");
  assert.equal(e((i) => (i.slabs[1].upToHours = 2)), "INVALID_SLABS");
  assert.equal(e((i) => (i.slabs[0].rate = -5)), "INVALID_SLABS");
  assert.equal(e((i) => (i.hourly.minHours = 9)), "INVALID_MIN_HOURS");
  assert.equal(e((i) => (i.fullDay.price = "1200")), "INVALID_FULL_DAY");
  assert.equal(e((i) => (i.night.startHour = 25)), "INVALID_NIGHT");
  assert.equal(e((i) => (i.billing.stepMinutes = 7)), "INVALID_STEP");
  assert.equal(e((i) => (i.leadHours = -1)), "INVALID_LEAD");
  assert.equal(e((i) => (i.cancel.fee = NaN)), "INVALID_CANCEL");
  assert.equal(e((i) => (i.trip.startEarlyHours = -2)), "INVALID_TRIP");
});
test("district list rules", () => {
  assert.deepEqual(parseDistricts(["Chennai", "Madurai"]), ["Chennai", "Madurai"]);
  assert.equal(parseDistricts([]), null);
  assert.equal(parseDistricts(["Chennai", "Chennai"]), null);
  assert.equal(parseDistricts(['Chennai"),x=eq.(']), null);
});
test("admin input", () => {
  const ok = parseAdmin({ mobile: "8248946539", name: "Kali", role: "area", districts: ["Chennai"] }, ["Chennai", "Madurai"]);
  assert.ok(ok.ok);
  assert.equal(parseAdmin({ mobile: "8248946539", name: "Kali", role: "area", districts: [] }, ["Chennai"]).ok, false);
  assert.equal(parseAdmin({ mobile: "8248946539", name: "Kali", role: "area", districts: ["Nowhere"] }, ["Chennai"]).ok, false);
  assert.equal(parseAdmin({ mobile: "1234", name: "Kali", role: "super" }, []).ok, false);
  const s = parseAdmin({ mobile: "8248946539", name: "Kali", role: "super", districts: ["Chennai"] }, ["Chennai"]);
  assert.ok(s.ok && s.value.districts.length === 0);
});
test("area scope", () => {
  const area: AdminCtx = { mobile: "9", name: "a", role: "area", districts: ["Chennai", "Tiruvallur"], canViewDocs: true };
  const sup: AdminCtx = { ...area, role: "super", districts: [] };
  assert.equal(inScope(area, "Chennai"), true);
  assert.equal(inScope(area, "Madurai"), false);
  assert.equal(inScope(area, null), false);
  assert.equal(inScope(sup, null), true);
  assert.equal(scopeFilter(sup), "");
  assert.match(scopeFilter(area), /^&district=in\./);
  assert.equal(scopeFilter({ ...area, districts: [] }).includes("%22-%22"), true);
});

test("full admin role has no districts and is accepted", () => {
  const r = parseAdmin({ mobile: "9000011111", name: "Ravi", role: "admin", districts: ["Chennai"] }, ["Chennai"]);
  assert.equal(r.ok && r.value.role, "admin");
  assert.deepEqual(r.ok && r.value.districts, []);
  const a: AdminCtx = { mobile: "9", name: "a", role: "admin", districts: [], canViewDocs: true };
  assert.equal(inScope(a, "Madurai"), true);
  assert.equal(scopeFilter(a), "");
});
test("text edit keeps placeholders, resets with null, rejects unknown keys", () => {
  const base = { a: "From {rate1} per hour", b: "Hello", c: ["x"] };
  assert.equal(parseTextEdit(base, "a", "Only {rate1} an hour").ok, true);
  assert.equal(parseTextEdit(base, "a", "Only 150 an hour").ok, false);
  assert.equal(parseTextEdit(base, "a", "Only {rate2} an hour").ok, false);
  assert.deepEqual(parseTextEdit(base, "b", null), { ok: true, key: "b", value: null });
  assert.equal(parseTextEdit(base, "zzz", "x").ok, false);
  assert.equal(parseTextEdit(base, "c", "x").ok, false);
  assert.equal(parseTextEdit(base, "b", "   ").ok, false);
});

// ---- business details: phone, email, logo ----

test("business: phone becomes the call number, the WhatsApp number and the shown number", () => {
  const base = JSON.parse(JSON.stringify(cur)) as PricingConfig;
  const r = parseBusiness(base, { phone: "98765 43210" }, 1);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.value.business.phone, "919876543210");
    assert.equal(r.value.business.phoneDisplay, "98765 43210");
    assert.equal(r.value.business.countryCode, "91");
    assert.equal(r.value.business.name, base.business.name);
    assert.equal(r.logo, "keep");
    assert.deepEqual(r.value.hourly, base.hourly, "rates are not touched");
  }
  for (const p of ["12345", "5876543210", "98765432101", "abcdefghij"]) assert.equal(parseBusiness(base, { phone: p }, 1).ok, false, p);
});

test("business: email is checked, and can be cleared", () => {
  const base = JSON.parse(JSON.stringify(cur)) as PricingConfig;
  const a = parseBusiness(base, { email: " help@actingdrivers4u.in " }, 1);
  assert.ok(a.ok && a.value.business.email === "help@actingdrivers4u.in");
  if (a.ok) {
    const b = parseBusiness(a.value, { email: "" }, 1);
    assert.ok(b.ok && b.value.business.email === undefined);
  }
  for (const e of ["nope", "a@b", "a b@c.in", "<x>@y.in"]) assert.equal(parseBusiness(base, { email: e }, 1).ok, false, e);
});

test("business: logo must be a real small picture of the stated type", () => {
  const base = JSON.parse(JSON.stringify(cur)) as PricingConfig;
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
  const good = parseBusiness(base, { logo: "data:image/png;base64," + png.toString("base64") }, 777);
  assert.ok(good.ok && good.value.business.logoV === 777 && typeof good.logo === "object" && good.logo.mime === "image/png");
  // text pretending to be a picture, wrong type, SVG (could carry scripts), too big
  assert.equal(parseBusiness(base, { logo: "data:image/png;base64," + Buffer.from("<svg onload=alert(1)>").toString("base64") }, 1).ok, false);
  assert.equal(parseBusiness(base, { logo: "data:image/jpeg;base64," + png.toString("base64") }, 1).ok, false);
  assert.equal(parseBusiness(base, { logo: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" }, 1).ok, false);
  const big = Buffer.concat([png, Buffer.alloc(310_000)]);
  assert.equal(parseBusiness(base, { logo: "data:image/png;base64," + big.toString("base64") }, 1).ok, false);
  // remove goes back to the built-in logo
  if (good.ok) {
    const gone = parseBusiness(good.value, { logo: null }, 2);
    assert.ok(gone.ok && gone.logo === "remove" && gone.value.business.logoV === undefined);
  }
});

test("car list is tidied and checked", () => {
  assert.deepEqual(parseCars([{ make: " Tata ", models: ["Nexon"] }]), [{ make: "Tata", models: ["Nexon"] }]);
  assert.equal(parseCars([{ make: "Tata", models: ["Nexon", "nexon"] }]), null);
  assert.equal(parseCars([{ make: "<b>", models: [] }]), null);
  assert.equal(parseCars([]), null);
});

test("business: app links must be https, and can be cleared", () => {
  const r = parseBusiness(cur, { androidUrl: "https://play.google.com/store/apps/details?id=in.actingdrivers4u.app" }, 1);
  assert.ok(r.ok && r.value.business.androidUrl?.startsWith("https://play."));
  if (r.ok) {
    const cleared = parseBusiness(r.value, { androidUrl: "" }, 1);
    assert.ok(cleared.ok && cleared.value.business.androidUrl === undefined);
  }
  for (const u of ["http://x.com", "javascript:alert(1)", "https://a b"]) assert.equal(parseBusiness(cur, { iosUrl: u }, 1).ok, false, u);
});
