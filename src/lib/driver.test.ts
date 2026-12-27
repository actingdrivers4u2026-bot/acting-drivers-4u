import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDriver, sniffImage, ageOn } from "./driver.ts";
import { parseDriverContact } from "./driver.ts";
import { vehicleNo } from "./vehicle.ts";

const today = "2027-06-01";
const good = {
  name: "Murugan S", dob: "1990-05-10", gender: "Man", address: "12, Gandhi Street, Kolapakkam", district: "Chennai", city: "Chennai",
  pincode: "600128", licenceNo: "TN07 20110012345", licenceExpiry: "2032-01-01", aadhaarLast4: "1234",
  experienceYears: 8, hillExperienced: true, languages: ["Tamil", "English"], gears: ["Manual"],
  emergencyMobile: "9876543210", consent: true,
};
const err = (o: object) => { const r = parseDriver({ ...good, ...o }, today, "9000000001"); return r.ok ? "ok" : r.error; };

test("valid registration", () => {
  const r = parseDriver(good, today, "9000000001");
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.value.licenceNo, "TN0720110012345"); assert.equal(r.value.hillExperienced, true); }
});
test("rejects bad fields", () => {
  assert.equal(err({ name: "A" }), "INVALID_NAME");
  assert.equal(err({ dob: "2010-01-01" }), "INVALID_AGE");
  assert.equal(err({ dob: "1950-01-01" }), "INVALID_AGE");
  assert.equal(err({ dob: "nope" }), "INVALID_DOB");
  assert.equal(err({ gender: "x" }), "INVALID_GENDER");
  assert.equal(err({ pincode: "012345" }), "INVALID_PINCODE");
  assert.equal(parseDriver({ ...good, district: "Atlantis" }, today, "9000000001", ["Chennai"]).ok, false);
  assert.equal(err({ licenceNo: "12345" }), "INVALID_LICENCE");
  assert.equal(err({ licenceExpiry: "2027-05-31" }), "LICENCE_EXPIRED");
  assert.equal(err({ licenceExpiry: today }), "LICENCE_EXPIRED");
  assert.equal(err({ aadhaarLast4: "123456789012" }), "INVALID_AADHAAR");
  assert.equal(err({ experienceYears: -1 }), "INVALID_EXPERIENCE");
  assert.equal(err({ languages: ["Klingon"] }), "INVALID_LANGUAGES");
  assert.equal(err({ gears: [] }), "INVALID_GEARS");
  assert.equal(err({ emergencyMobile: "9000000001" }), "INVALID_EMERGENCY");
  assert.equal(err({ consent: false }), "CONSENT_REQUIRED");
});
test("age counts birthdays", () => {
  assert.equal(ageOn("2000-06-02", "2027-06-01"), 26);
  assert.equal(ageOn("2000-06-01", "2027-06-01"), 27);
});
test("image type comes from the bytes", () => {
  const pad = (a: number[]) => Uint8Array.from([...a, ...new Array(20).fill(0)]);
  assert.equal(sniffImage(pad([0xff, 0xd8, 0xff, 0xe0]))?.ext, "jpg");
  assert.equal(sniffImage(pad([0x89, 0x50, 0x4e, 0x47]))?.ext, "png");
  assert.equal(sniffImage(Uint8Array.from([..."RIFF", 0, 0, 0, 0, ..."WEBP", 0, 0].map((c) => (typeof c === "string" ? c.charCodeAt(0) : c))))?.ext, "webp");
  assert.equal(sniffImage(new TextEncoder().encode("<html><script>alert(1)</script></html>")), null);
  assert.equal(sniffImage(new Uint8Array(3)), null);
});

test("an approved driver can change contact details only", () => {
  const good = { address: "12 Main Road", city: "Chennai", district: "Chennai", pincode: "600001", languages: ["Tamil"], gears: ["Manual"], emergencyMobile: "9000000002", licenceNo: "X", status: "pending" };
  const r = parseDriverContact(good, "9000000001", ["Chennai"]);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal("licenceNo" in r.value || "status" in r.value, false);
  assert.equal(parseDriverContact({ ...good, emergencyMobile: "9000000001" }, "9000000001").ok, false);
  assert.equal(parseDriverContact({ ...good, languages: [] }, "9000000001").ok, false);
});

test("vehicle numbers are tidied and checked", () => {
  assert.equal(vehicleNo("tn 09 ab-1234"), "TN09AB1234");
  assert.equal(vehicleNo("22 BH 1234 AA"), "22BH1234AA");
  assert.equal(vehicleNo("1234"), "");
  assert.equal(vehicleNo(undefined), "");
});
