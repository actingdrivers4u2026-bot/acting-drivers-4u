// Sends a notification: saved for the bell inside the app, and pushed to the person's phones when Firebase is set up.
// It never throws, so a notification problem can never break a booking.
import { after } from "next/server";
import { listAdmins } from "./adminDb.ts";
import { deleteToken, insertNotification, tokensFor } from "./notifyDb.ts";
import { sendPush } from "./fcm.ts";
import { notifyText, type NBooking, type NInput, type NKind, type NLang } from "./notifyText.ts";
import type { StoredBooking } from "./db.ts";

export interface Job { mobile: string; kind: NKind; lang: NLang; input: NInput; url: string; ref?: string }

export async function deliver(j: Job): Promise<void> {
  try {
    const t = notifyText(j.kind, j.lang, j.input);
    await insertNotification({ mobile: j.mobile, kind: j.kind, title: t.title, body: t.body, url: j.url, ref: j.ref });
    const dead = await sendPush(await tokensFor(j.mobile), { title: t.title, body: t.body, url: j.url, ref: j.ref });
    await Promise.all(dead.map((x) => deleteToken(x)));
  } catch (e) {
    console.error("notify failed", j.kind, e);
  }
}

/** Runs after the response has gone out, so the person does not wait for it. */
export function notify(jobs: Job[]): void {
  if (jobs.length === 0) return;
  const run = async () => {
    await Promise.all(jobs.map(deliver));
  };
  try {
    after(run);
  } catch {
    void run(); // outside a request (for example a script)
  }
}

export const nBooking = (b: StoredBooking): NBooking => ({ ref: b.ref, kind: b.kind, date: b.start_date, time: b.start_time.slice(0, 5), from: b.pickup, to: b.drop_location });
export const customerLang = (b: StoredBooking): NLang => (b.lang === "ta" ? "ta" : "en");
/** A driver who speaks Tamil but not English gets Tamil texts. */
export const driverLang = (languages: string[] | null | undefined): NLang =>
  languages && languages.includes("Tamil") && !languages.includes("English") ? "ta" : "en";

/** The admins who should hear about something in this district. */
export async function adminMobiles(district: string | null): Promise<string[]> {
  try {
    return (await listAdmins())
      .filter((a) => a.active && (a.role !== "area" || (!!district && a.districts.includes(district))))
      .map((a) => a.mobile);
  } catch {
    return [];
  }
}
