// Rules for what an admin may change in the rates, and the check that runs before saving.
import { PLACE_RE } from "./placeSearch.ts";
import { sniffImage } from "./driver.ts";
import type { PricingConfig } from "./pricing/engine.ts";

export const DISTRICT_RE = PLACE_RE;

const isNum = (n: unknown, min: number, max: number): n is number => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
const isInt = (n: unknown, min: number, max: number): n is number => isNum(n, min, max) && Number.isInteger(n);

/** Takes only the editable fields from `input` and puts them on a copy of `current`. Business details, texts and extras never change here. */
export function mergePricing(current: PricingConfig, input: unknown): { ok: true; value: PricingConfig } | { ok: false; error: string } {
  const i = (input ?? {}) as Record<string, any>;
  const bad = (error: string) => ({ ok: false as const, error });
  const slabsIn = i.slabs;
  if (!Array.isArray(slabsIn) || slabsIn.length < 1 || slabsIn.length > 4) return bad("INVALID_SLABS");
  let prev = 0;
  for (const s of slabsIn) {
    if (!isInt(s?.upToHours, 1, 24) || !isNum(s?.rate, 1, 100000) || s.upToHours <= prev) return bad("INVALID_SLABS");
    prev = s.upToHours;
  }
  if (!isInt(i.hourly?.minHours, 1, 12) || i.hourly.minHours > prev) return bad("INVALID_MIN_HOURS");
  const pk = (k: "fullDay" | "hillStation") =>
    isNum(i[k]?.price, 1, 1000000) && isInt(i[k]?.hours, 1, 24) && isNum(i[k]?.extraHourRate, 0, 100000);
  if (!pk("fullDay")) return bad("INVALID_FULL_DAY");
  if (!pk("hillStation")) return bad("INVALID_HILL");
  if (!isNum(i.night?.perHour, 0, 100000) || !isInt(i.night?.startHour, 0, 23) || !isInt(i.night?.endHour, 0, 23)) return bad("INVALID_NIGHT");
  if (!isNum(i.returnFare?.perHour, 0, 100000)) return bad("INVALID_RETURN_FARE");
  if (![15, 30, 60].includes(i.billing?.stepMinutes)) return bad("INVALID_STEP");
  const grace = i.billing?.graceMinutes ?? current.billing.graceMinutes ?? 15;
  const share = i.returnFare?.hoursPct ?? current.returnFare.hoursPct ?? 100;
  if (!isNum(grace, 0, 60) || ![0, 50, 100].includes(share)) return bad("INVALID_STEP");
  if (!isNum(i.leadHours, 0, 72)) return bad("INVALID_LEAD");
  if (!isNum(i.cancel?.freeBeforeHours, 0, 72) || !isNum(i.cancel?.fee, 0, 100000)) return bad("INVALID_CANCEL");
  if (!(i.trip?.startEarlyHours === -1 || isNum(i.trip?.startEarlyHours, 0, 24))) return bad("INVALID_TRIP");
  const contact = i.trip.contactHours ?? current.trip?.contactHours ?? 1;
  if (!isNum(contact, 0.5, 24)) return bad("INVALID_TRIP");
  const p = (o: { price: number; hours: number; extraHourRate: number }) => ({ price: o.price, hours: o.hours, extraHourRate: o.extraHourRate });
  return {
    ok: true,
    value: {
      ...current,
      hourly: { minHours: i.hourly.minHours },
      slabs: slabsIn.map((s: { upToHours: number; rate: number }) => ({ upToHours: s.upToHours, rate: s.rate })),
      fullDay: p(i.fullDay),
      hillStation: p(i.hillStation),
      night: { perHour: i.night.perHour, startHour: i.night.startHour, endHour: i.night.endHour },
      returnFare: { perHour: i.returnFare.perHour, hoursPct: share },
      billing: { stepMinutes: i.billing.stepMinutes, graceMinutes: grace },
      leadHours: i.leadHours,
      cancel: { freeBeforeHours: i.cancel.freeBeforeHours, fee: i.cancel.fee },
      trip: { startEarlyHours: i.trip.startEarlyHours, contactHours: contact },
    },
  };
}

export function parseDistricts(input: unknown): string[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 2000) return null;
  const out = input.map((x) => (typeof x === "string" ? x.trim() : ""));
  if (out.some((x) => !DISTRICT_RE.test(x)) || new Set(out).size !== out.length) return null;
  return out;
}

export interface AdminInput {
  mobile: string;
  name: string;
  role: "super" | "admin" | "area";
  districts: string[];
  active: boolean;
  canViewDocs: boolean;
}

export function parseAdmin(b: unknown, allowed: string[]): { ok: true; value: AdminInput } | { ok: false; error: string } {
  const o = (b ?? {}) as Record<string, unknown>;
  const bad = (error: string) => ({ ok: false as const, error });
  if (typeof o.mobile !== "string" || !/^[6-9]\d{9}$/.test(o.mobile)) return bad("INVALID_MOBILE");
  const name = typeof o.name === "string" ? o.name.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 60) : "";
  if (name.length < 2) return bad("INVALID_NAME");
  if (o.role !== "super" && o.role !== "admin" && o.role !== "area") return bad("INVALID_ROLE");
  const districts = Array.isArray(o.districts) ? [...new Set(o.districts.filter((d): d is string => typeof d === "string"))] : [];
  if (districts.some((d) => !allowed.includes(d))) return bad("INVALID_DISTRICT");
  if (o.role === "area" && districts.length === 0) return bad("DISTRICT_REQUIRED");
  return { ok: true, value: { mobile: o.mobile, name, role: o.role, districts: o.role === "area" ? districts : [], active: o.active !== false, canViewDocs: o.canViewDocs !== false } };
}

const PH = /\{(\w+)\}/g;
const placeholders = (t: string) => [...t.matchAll(PH)].map((m) => m[1]).sort().join(",");

/** Checks one text edit. The new text must keep the same {placeholders} as the original, so numbers like {rate1} still fill in. */
export function parseTextEdit(base: Record<string, string | string[]>, key: unknown, value: unknown): { ok: true; key: string; value: string | null } | { ok: false; error: string } {
  if (typeof key !== "string" || typeof base[key] !== "string") return { ok: false, error: "INVALID_KEY" };
  if (value === null) return { ok: true, key, value: null }; // back to the default text
  if (typeof value !== "string") return { ok: false, error: "INVALID_TEXT" };
  const v = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (v.length < 1 || v.length > 500) return { ok: false, error: "INVALID_TEXT" };
  if (placeholders(v) !== placeholders(base[key] as string)) return { ok: false, error: "PLACEHOLDERS_CHANGED" };
  return { ok: true, key, value: v };
}

export const MAX_LOGO_BYTES = 300_000;
export type LogoChange = "keep" | "remove" | { mime: string; b64: string };

/** Phone, support email and logo: the details that show on every screen. Anything else in `current` stays as it is. */
export function parseBusiness(
  current: PricingConfig,
  input: unknown,
  nowMs: number,
): { ok: true; value: PricingConfig; logo: LogoChange } | { ok: false; error: string } {
  const i = (input ?? {}) as { phone?: unknown; email?: unknown; logo?: unknown; androidUrl?: unknown; iosUrl?: unknown };
  const bad = (error: string) => ({ ok: false as const, error });
  const b = { ...current.business };
  if (i.phone !== undefined) {
    const d = String(i.phone).replace(/[\s-]/g, "");
    if (!/^[6-9]\d{9}$/.test(d)) return bad("INVALID_PHONE");
    b.phone = current.business.countryCode + d;
    b.phoneDisplay = `${d.slice(0, 5)} ${d.slice(5)}`;
  }
  if (i.email !== undefined) {
    const e = String(i.email).trim();
    if (e === "") delete b.email;
    else if (e.length > 100 || !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(e)) return bad("INVALID_EMAIL");
    else b.email = e;
  }
  for (const k of ["androidUrl", "iosUrl"] as const) {
    if (i[k] === undefined) continue;
    const u = String(i[k]).trim();
    if (u === "") delete b[k];
    else if (u.length > 300 || !/^https:\/\/[^\s"'<>]+$/.test(u)) return bad("INVALID_LINK");
    else b[k] = u;
  }
  let logo: LogoChange = "keep";
  if (i.logo === null) {
    logo = "remove";
    delete b.logoV;
  } else if (i.logo !== undefined) {
    const m = typeof i.logo === "string" ? /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(i.logo) : null;
    if (!m) return bad("INVALID_LOGO");
    const bytes = Buffer.from(m[2], "base64");
    const t = bytes.length <= MAX_LOGO_BYTES ? sniffImage(bytes) : null;
    if (!t || t.mime !== m[1]) return bad("INVALID_LOGO");
    logo = { mime: t.mime, b64: m[2] };
    b.logoV = nowMs;
  }
  return { ok: true, value: { ...current, business: b }, logo };
}
