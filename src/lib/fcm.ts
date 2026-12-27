// Sends push notifications to Android phones through Firebase Cloud Messaging (HTTP v1).
// No library is needed. The service account key (a JSON file from Firebase) goes in the env var FCM_SERVICE_ACCOUNT,
// either as the JSON itself or base64 of it. Without it, pushes are skipped and the in-app bell still works.
import { createSign } from "node:crypto";

export interface ServiceAccount { project_id: string; client_email: string; private_key: string }

export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw) return null;
  try {
    const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const j = JSON.parse(text) as Partial<ServiceAccount>;
    if (!j.project_id || !j.client_email || !j.private_key) return null;
    return { project_id: j.project_id, client_email: j.client_email, private_key: j.private_key.replace(/\\n/g, "\n") };
  } catch {
    return null;
  }
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** Signed login request (JWT, RS256) that Google exchanges for an access token. */
export function signJwt(sa: ServiceAccount, nowSec: number): string {
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64u(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );
  const sig = createSign("RSA-SHA256").update(`${head}.${claims}`).sign(sa.private_key);
  return `${head}.${claims}.${b64u(sig)}`;
}

export interface PushMessage { title: string; body: string; url?: string; ref?: string }

export function fcmBody(token: string, m: PushMessage) {
  return {
    message: {
      token,
      notification: { title: m.title, body: m.body },
      data: { url: m.url ?? "/notifications", ref: m.ref ?? "" },
      android: { priority: "HIGH", notification: { channel_id: "default", sound: "default" } },
    },
  };
}

let cached: { token: string; exp: number } | null = null;

async function accessToken(sa: ServiceAccount): Promise<string | null> {
  const now = Date.now();
  if (cached && cached.exp - 60_000 > now) return cached.token;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: signJwt(sa, Math.floor(now / 1000)) }),
  });
  if (!res.ok) {
    console.error("FCM token request failed", res.status);
    return null;
  }
  const j = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) return null;
  cached = { token: j.access_token, exp: now + (j.expires_in ?? 3600) * 1000 };
  return j.access_token;
}

export function pushEnabled(): boolean {
  return !!parseServiceAccount(process.env.FCM_SERVICE_ACCOUNT);
}

/** Returns the tokens that Google says are dead, so the caller can delete them. Never throws. */
export async function sendPush(tokens: string[], m: PushMessage): Promise<string[]> {
  const dead: string[] = [];
  try {
    const sa = parseServiceAccount(process.env.FCM_SERVICE_ACCOUNT);
    if (!sa || tokens.length === 0) return dead;
    const at = await accessToken(sa);
    if (!at) return dead;
    await Promise.all(
      tokens.map(async (t) => {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
          method: "POST",
          headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" },
          body: JSON.stringify(fcmBody(t, m)),
        });
        if (res.ok) return;
        const text = await res.text();
        if (res.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(text)) dead.push(t);
        else console.error("FCM send failed", res.status, text.slice(0, 200));
      }),
    );
  } catch (e) {
    console.error("FCM error", e);
  }
  return dead;
}
