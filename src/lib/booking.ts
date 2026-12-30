import { quote, validateQuoteInput, type PricingConfig, type Quote } from "./pricing/engine.ts";
import { isBeforeEarliest, SAVE_GRACE_MIN } from "./time.ts";
import type { Trip } from "./render";

/** A typed or picked phone number as 10 digits: spaces, +91 and a leading 0 are dropped. */
export function cleanPhone(v: string): string {
  let d = v.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d.slice(0, 10);
}

export interface BookingRequest extends Trip {
  lang: string;
  accepted: boolean;
}

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";

export type ParseResult =
  | { ok: true; value: BookingRequest; quote: Quote }
  | { ok: false; error: string };

/** Validates a booking sent by a client and prices it again on the server. */
export function parseBooking(cfg: PricingConfig, body: unknown, nowMs: number = Date.now(), districts?: string[]): ParseResult {
  const b = (body ?? {}) as Record<string, unknown>;
  const kind = b.kind;
  const trip = b.trip;
  if (kind !== "Hourly" && kind !== "Day" && kind !== "Hill") return { ok: false, error: "INVALID_KIND" };
  if (trip !== "Round" && trip !== "Single") return { ok: false, error: "INVALID_TRIP" };
  const v: BookingRequest = {
    kind,
    trip,
    pref: b.pref === "Woman" ? "Woman" : "Any",
    date: clean(b.date, 10),
    time: clean(b.time, 5),
    hours: kind === "Hourly" ? Number(b.hours) : undefined,
    endDate: kind === "Hourly" ? undefined : clean(b.endDate, 10),
    endTime: kind === "Hourly" ? undefined : clean(b.endTime, 5) || undefined,
    district: clean(b.district, 60),
    from: clean(b.from, 120),
    to: clean(b.to, 120),
    name: clean(b.name, 60),
    mobile: clean(b.mobile, 10),
    ...(b.forOther === true ? { forOther: true, riderName: clean(b.riderName, 60), riderMobile: clean(b.riderMobile, 10) } : {}),
    car: clean(b.car, 60),
    gear: b.gear === "Automatic" ? "Automatic" : "Manual",
    lang: clean(b.lang, 5) || "en",
    accepted: b.accepted === true,
  };
  if (!v.accepted) return { ok: false, error: "TERMS_NOT_ACCEPTED" };
  if (v.name.length < 2) return { ok: false, error: "INVALID_NAME" };
  if (!/^[6-9]\d{9}$/.test(v.mobile)) return { ok: false, error: "INVALID_MOBILE" };
  if (v.forOther && ((v.riderName ?? "").length < 2 || !/^[6-9]\d{9}$/.test(v.riderMobile ?? ""))) return { ok: false, error: "INVALID_RIDER" };
  if (districts && !districts.includes(v.district)) return { ok: false, error: "INVALID_DISTRICT" };
  if (v.from.length < 2 || v.to.length < 2) return { ok: false, error: "INVALID_LOCATION" };
  if (v.car.length < 2) return { ok: false, error: "INVALID_CAR" };
  const bad = validateQuoteInput(cfg, v);
  if (bad) return { ok: false, error: bad };
  if (isBeforeEarliest(cfg, v.date, v.time, nowMs, SAVE_GRACE_MIN)) return { ok: false, error: "TOO_SOON" };
  const q = quote(cfg, v);
  if (!q) return { ok: false, error: "INCOMPLETE" };
  return { ok: true, value: v, quote: q };
}

export function newRef(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "AD";
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  for (const x of a) s += chars[x % chars.length];
  return s;
}

/** Secret that lets the customer who made a booking view and cancel it. Stored only as a hash. */
export function newToken(): string {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => x.toString(16).padStart(2, "0")).join("");
}

export async function hashToken(token: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, "0")).join("");
}
