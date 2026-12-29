import { test } from "node:test";
import assert from "node:assert/strict";
import { notifyText, shortWhen, startsSoon, type NBooking, type NKind } from "./notifyText.ts";

const b: NBooking = { ref: "AD7K3M9P", kind: "Hourly", date: "2027-06-02", time: "14:05", from: "Kolapakkam", to: "Airport" };

test("time format is the same on every server", () => {
  assert.equal(shortWhen("2027-06-02", "14:05"), "2 Jun, 2:05 PM");
  assert.equal(shortWhen("2027-12-31", "00:00"), "31 Dec, 12:00 AM");
});

test("every kind gives a title and body in English and Tamil", () => {
  const kinds: NKind[] = ["booking_new", "driver_assigned", "driver_changed", "driver_removed", "booking_cancelled", "trip_started", "trip_finished", "trip_reminder", "driver_review", "driver_status", "commission_due", "commission_received"];
  for (const k of kinds) {
    for (const lang of ["en", "ta"] as const) {
      for (const who of ["customer", "admin"] as const) {
        const t = notifyText(k, lang, { booking: b, driverName: "Murugan", customerName: "Kali", amount: 1234, reason: "test", status: "needs_update", who });
        assert.ok(t.title.length > 0 && t.body.length > 0, `${k} ${lang}`);
        assert.ok(!/undefined|NaN|\[object/.test(t.title + t.body), `${k} ${lang}: ${t.title} ${t.body}`);
        if (lang === "ta") assert.ok(/[\u0B80-\u0BFF]/.test(t.title + t.body), `${k} has no Tamil`);
      }
    }
  }
});

test("customer and driver get different assignment texts", () => {
  const c = notifyText("driver_assigned", "en", { booking: b, driverName: "Murugan", customerName: "Kali", who: "customer" });
  const d = notifyText("driver_assigned", "en", { booking: b, driverName: "Murugan", customerName: "Kali", who: "admin" });
  assert.ok(c.body.includes("Murugan") && c.body.includes(b.ref));
  assert.ok(d.body.includes("Kali") && d.body.includes("Kolapakkam → Airport"));
});

test("final bill is shown with the rupee sign", () => {
  assert.ok(notifyText("trip_finished", "en", { booking: b, amount: 1234 }).body.includes("₹1,234"));
});

test("every driver status has its own message", () => {
  const titles = new Set(["approved", "needs_update", "rejected", "suspended", "hold"].map((s) => notifyText("driver_status", "en", { status: s }).title));
  assert.equal(titles.size, 5);
});

test("reminder window uses India time", () => {
  // 10:00 India = 04:30 UTC
  const start = Date.UTC(2027, 5, 2, 4, 30);
  const hour = 3_600_000;
  assert.equal(startsSoon("2027-06-02", "10:00", start - 1.5 * hour, 2 * hour), true);
  assert.equal(startsSoon("2027-06-02", "10:00", start - 3 * hour, 2 * hour), false, "too early");
  assert.equal(startsSoon("2027-06-02", "10:00", start + 60_000, 2 * hour), false, "already started");
});

test("new booking tells the admin which earlier driver the customer asked for", () => {
  const withReq = notifyText("booking_new", "en", { booking: b, customerName: "Kali", requested: "Murugan S" });
  assert.ok(withReq.body.includes("Asked for driver: Murugan S"));
  assert.ok(!notifyText("booking_new", "en", { booking: b, customerName: "Kali" }).body.includes("Asked for"));
  assert.ok(/[\u0B80-\u0BFF]/.test(notifyText("booking_new", "ta", { booking: b, requested: "Murugan S" }).body));
});

test("customer is told if the driver they asked for was given or was busy", () => {
  const got = notifyText("driver_assigned", "en", { booking: b, driverName: "Murugan", who: "customer", asked: { name: "Murugan", got: true } });
  assert.ok(got.body.includes("As you asked"));
  const no = notifyText("driver_assigned", "en", { booking: b, driverName: "Suresh", who: "customer", asked: { name: "Murugan", got: false } });
  assert.ok(no.body.includes("Murugan was not free") && no.body.includes("Suresh"));
  assert.ok(!notifyText("driver_assigned", "en", { booking: b, driverName: "Suresh", who: "customer" }).body.includes("asked"));
});
