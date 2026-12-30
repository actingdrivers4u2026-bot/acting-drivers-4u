import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cancelRecords, contactFromMs, contactHours, contactOpen, DRIVER_ASKED, hoursText, onWatch } from "./cancelWatch.ts";

const reasons = JSON.parse(readFileSync(new URL("../data/i18n/en.json", import.meta.url), "utf8")).cancelReasons as string[];
const row = (driver_id: number, cancel_reason: string, user_mobile = "9000000001") => ({ driver_id, cancel_reason, user_mobile });

test("only the customer's cancellations count against a driver", () => {
  assert.ok(reasons.includes(DRIVER_ASKED));
  const m = cancelRecords([row(1, "Plans changed"), row(1, "Cancelled by Acting Drivers 4U: no show"), row(2, DRIVER_ASKED), row(3, "Other"), row(3, "Other", "9000000002")], reasons);
  assert.equal(m.get(1)?.count, 1);
  assert.equal(onWatch(m.get(1)!), false);
  assert.equal(onWatch(m.get(2)!), true); // one "driver asked me" is enough
  assert.deepEqual(m.get(3), { count: 2, asked: 0, repeat: false });
});

test("the number is shown an hour before, or from when the trip may be started", () => {
  const start = Date.UTC(2027, 0, 1, 10);
  assert.equal(contactFromMs(start, start), start - 3600000);
  assert.equal(contactFromMs(start, start - 7200000), start - 7200000);
  assert.equal(contactFromMs(start, 0), start - 3600000); // "start at any time" does not show the number early
  assert.equal(contactOpen("assigned", start, start - 1), false);
  assert.equal(contactOpen("assigned", start, start), true);
  assert.equal(contactOpen("ongoing", start, 0), true);
  assert.equal(contactOpen("completed", start, start + 1), false);
});

test("the admin's time for showing the number", () => {
  const start = Date.parse("2027-01-10T10:00:00Z");
  assert.equal(contactFromMs(start, start, 3), start - 3 * 3600000);
  assert.equal(contactHours({ contactHours: 0.5, startEarlyHours: 1 }), 1);
  assert.equal(contactHours({ contactHours: 4 }), 4);
  assert.equal(hoursText(0.5), "30 minutes");
  assert.equal(hoursText(2), "2 hours");
});

