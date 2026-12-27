import { test } from "node:test";
import assert from "node:assert/strict";
import { createSession, readSession, cookieFrom } from "./session.ts";
import { otpMode, verifyOtp, sendOtp } from "./otp.ts";
import { canAccess } from "./access.ts";
import { hashToken } from "./booking.ts";

test("session round trip", async () => {
  const t = await createSession("8248946539");
  assert.deepEqual(await readSession(t), { mobile: "8248946539", name: null });
  const n = await createSession("8248946539", "கலி முத்து");
  assert.deepEqual(await readSession(n), { mobile: "8248946539", name: "கலி முத்து" });
});
test("tampered or expired session is rejected", async () => {
  const t = await createSession("8248946539");
  const [b, s] = t.split(".");
  const evil = btoa(JSON.stringify({ m: "9999999999", e: Date.now() + 1e9 })).replace(/=+$/, "");
  assert.equal(await readSession(`${evil}.${s}`), null);
  assert.equal(await readSession(b + "." + s.slice(0, -2) + "AA"), null);
  assert.equal(await readSession(t, Date.now() + 31 * 86400000), null);
  assert.equal(await readSession(null), null);
  assert.equal(await readSession("garbage"), null);
});
test("cookie parsing", () => {
  const req = new Request("http://x", { headers: { cookie: "a=1; ad_session=abc.def; b=2" } });
  assert.equal(cookieFrom(req, "ad_session"), "abc.def");
  assert.equal(cookieFrom(req, "zzz"), null);
});
test("fixed otp: only the fixed code works", async () => {
  delete process.env.OTP_MODE;
  (process.env as Record<string, string>).NODE_ENV = "development";
  assert.equal(otpMode(), "fixed");
  assert.equal(await verifyOtp("8248946539", "123456"), true);
  assert.equal(await verifyOtp("8248946539", "000000"), false);
  assert.equal(await verifyOtp("8248946539", "12345"), false);
  assert.equal(await sendOtp("8248946539"), "sent");
});
test("production without OTP_MODE refuses to run with a known code", async () => {
  delete process.env.OTP_MODE;
  (process.env as Record<string, string>).NODE_ENV = "production";
  assert.equal(otpMode(), null);
  assert.equal(await verifyOtp("8248946539", "123456"), false);
  assert.equal(await sendOtp("8248946539"), "NOT_CONFIGURED");
  (process.env as Record<string, string>).NODE_ENV = "development";
});
test("booking access: owner or token holder only", async () => {
  const tok = "a".repeat(32);
  const b = { token_hash: await hashToken(tok), user_mobile: "8248946539" };
  assert.equal(await canAccess(b, "", { mobile: "8248946539" }), true);
  assert.equal(await canAccess(b, "", { mobile: "9876543210" }), false);
  assert.equal(await canAccess(b, tok, null), true);
  assert.equal(await canAccess(b, "b".repeat(32), null), false);
  assert.equal(await canAccess(b, "", null), false);
});
