import { test } from "node:test";
import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { fcmBody, parseServiceAccount, signJwt } from "./fcm.ts";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const sa = { project_id: "demo-proj", client_email: "svc@demo-proj.iam.gserviceaccount.com", private_key: pem };

test("service account is read from JSON or base64, and bad input gives null", () => {
  const json = JSON.stringify(sa);
  assert.equal(parseServiceAccount(json)?.project_id, "demo-proj");
  assert.equal(parseServiceAccount(Buffer.from(json).toString("base64"))?.client_email, sa.client_email);
  assert.equal(parseServiceAccount(JSON.stringify({ ...sa, private_key: undefined })), null);
  assert.equal(parseServiceAccount("not json"), null);
  assert.equal(parseServiceAccount(undefined), null);
});

test("escaped newlines in the private key (common in env vars) are repaired", () => {
  const flat = JSON.stringify({ ...sa, private_key: pem.replace(/\n/g, "\\n") }).replace(/\\\\n/g, "\\n");
  const got = parseServiceAccount(flat);
  assert.ok(got && got.private_key.includes("\n"));
  assert.doesNotThrow(() => signJwt(got, 1_800_000_000));
});

test("JWT has the right claims and a valid RS256 signature", () => {
  const jwt = signJwt(sa, 1_800_000_000);
  const [h, c, s] = jwt.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(h, "base64url").toString()), { alg: "RS256", typ: "JWT" });
  const claims = JSON.parse(Buffer.from(c, "base64url").toString());
  assert.equal(claims.iss, sa.client_email);
  assert.equal(claims.aud, "https://oauth2.googleapis.com/token");
  assert.equal(claims.scope, "https://www.googleapis.com/auth/firebase.messaging");
  assert.equal(claims.exp - claims.iat, 3600);
  assert.ok(createVerify("RSA-SHA256").update(`${h}.${c}`).verify(publicKey, Buffer.from(s, "base64url")));
});

test("FCM message carries title, body, link and the Android channel", () => {
  const m = fcmBody("tok123", { title: "Hi", body: "There", url: "/booking/AD1", ref: "AD1" }).message;
  assert.equal(m.token, "tok123");
  assert.deepEqual(m.notification, { title: "Hi", body: "There" });
  assert.equal(m.data.url, "/booking/AD1");
  assert.equal(m.android.notification.channel_id, "default");
  assert.equal(fcmBody("t", { title: "a", body: "b" }).message.data.url, "/notifications");
});
