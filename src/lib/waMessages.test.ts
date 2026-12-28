import { test } from "node:test";
import assert from "node:assert/strict";
import { customerMessage, driverMessage, waLink, type WaBooking } from "./waMessages.ts";

const b: WaBooking = {
  ref: "AD7K3M9P", kind: "Hourly", tripType: "Round", date: "2027-06-02", time: "10:00", endDate: null, hours: 4,
  from: "Kolapakkam", to: "Chennai Airport", car: "Swift", gear: "Manual", total: 480,
  customer: { name: "Kali Muthu", mobile: "8015559213" }, driver: { name: "Murugan S", mobile: "9876543210" },
};

test("customer message has driver details, time, places, estimate", () => {
  const m = customerMessage("en", b, "https://app.example");
  for (const s of ["AD7K3M9P", "Murugan S", "9876543210", "10:00 AM", "Kolapakkam", "Chennai Airport", "Swift", "₹480", "4 hours", "round trip", "https://app.example"]) assert.ok(m.includes(s), s);
  assert.ok(!m.includes("8015559213"), "customer's own number is not repeated");
});
test("driver message has the trip details, without the customer's number", () => {
  const m = driverMessage("en", b, "https://app.example");
  for (const s of ["Kali Muthu", "Kolapakkam", "Chennai Airport", "Swift (Manual)", "AD7K3M9P", "/driver"]) assert.ok(m.includes(s), s);
  assert.ok(!m.includes("8015559213"));
});
test("Tamil messages carry the same facts", () => {
  const m = customerMessage("ta", b, "https://app.example");
  for (const s of ["Murugan S", "9876543210", "Kolapakkam", "₹480", "AD7K3M9P"]) assert.ok(m.includes(s), s);
  assert.ok(/[\u0B80-\u0BFF]/.test(m));
});
test("multi-day trip shows the date range and the link is encoded", () => {
  const m = driverMessage("en", { ...b, kind: "Day", endDate: "2027-06-04", hours: null, tripType: "Single" }, "https://a");
  assert.ok(m.includes("2027-06-02 to 2027-06-04") && m.includes("one way") && m.includes("Multi-day"));
  const u = waLink("91", "9876543210", "a b\nc");
  assert.equal(u, "https://wa.me/919876543210?text=a%20b%0Ac");
});
