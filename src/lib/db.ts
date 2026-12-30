import type { StatRow } from "./driverStats.ts";
// Tiny Supabase REST client (no SDK). Server side only: it uses the service role key.
// If SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing, every function returns
// null and the app falls back to the JSON files in src/data, so it still runs.

import { groupPrevious, type PrevDriver, type PrevRow } from "./previousDrivers.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const dbEnabled = () => Boolean(url && key);

export async function rest(path: string, init: RequestInit & { next?: { revalidate: number } } = {}) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key as string,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  return res;
}

export async function getSetting<T>(name: string): Promise<T | null> {
  if (!dbEnabled()) return null;
  try {
    const res = await rest(`settings?key=eq.${encodeURIComponent(name)}&select=value`, {
      next: { revalidate: 60 },
    });
    const rows = (await res.json()) as { value: T }[];
    return rows[0]?.value ?? null;
  } catch (e) {
    console.error("getSetting failed", name, e);
    return null;
  }
}

export interface BookingRow {
  preferred_driver_id?: number | null;
  /** who travels, when booked for somebody else */
  rider_name?: string | null;
  rider_mobile?: string | null;
  ref: string;
  name: string;
  mobile: string;
  car_model: string;
  gear: string;
  kind: string;
  trip_type: string;
  driver_pref: string;
  start_date: string;
  start_time: string;
  end_date: string | null;
  hours: number | null;
  pickup: string;
  drop_location: string;
  total: number;
  quote: unknown;
  lang: string;
  token_hash: string;
  user_mobile: string;
  district: string;
}

/** Returns true when the row was stored, false when no database is configured. */
/** Approved drivers this customer has finished a trip with. */
export async function previousDrivers(mobile: string): Promise<PrevDriver[]> {
  if (!dbEnabled()) return [];
  const res = await rest(
    `bookings?user_mobile=eq.${encodeURIComponent(mobile)}&status=eq.completed&driver_id=not.is.null&select=ref,start_date,driver_id,drivers!bookings_driver_id_fkey(id,name,is_woman,status)&order=start_date.desc&limit=200`,
    { cache: "no-store" },
  );
  return groupPrevious((await res.json()) as PrevRow[]);
}

/** The car and gear of the customer's latest booking, to fill the next one. */
export async function lastCar(mobile: string): Promise<{ car: string; gear: "Manual" | "Automatic" } | null> {
  if (!dbEnabled()) return null;
  const res = await rest(`bookings?user_mobile=eq.${encodeURIComponent(mobile)}&car_model=neq.&select=car_model,gear&order=id.desc&limit=1`, { cache: "no-store" });
  const row = ((await res.json()) as { car_model: string; gear: string }[])[0];
  return row ? { car: row.car_model, gear: row.gear === "Automatic" ? "Automatic" : "Manual" } : null;
}

/** False when the trip has started or ended. */
export async function setCar(ref: string, car: string, gear: "Manual" | "Automatic"): Promise<boolean> {
  const res = await rest(`bookings?ref=eq.${encodeURIComponent(ref)}&status=in.(new,assigned)`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ car_model: car, gear }) });
  return ((await res.json()) as unknown[]).length > 0;
}

export async function insertBooking(row: BookingRow): Promise<boolean> {
  if (!dbEnabled()) return false;
  await rest("bookings", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(row),
  });
  return true;
}

export interface StoredBooking extends Omit<BookingRow, "quote"> {
  vehicle_no?: string | null;
  rc_insurance_checked_at?: string | null;
  insurance_expiry?: string | null;
  insurer?: string | null;
  policy_no?: string | null;
  quote: { lines: unknown[]; notes: unknown[]; days?: number | null; returnTime?: string };
  id: number;
  driver_id: number | null;
  name: string;
  mobile: string;
  trip_started_at: string | null;
  trip_finished_at: string | null;
  final_total: number | null;
  final_quote: { lines: unknown[] } | null;
  paid_method: string | null;
  paid_at: string | null;
  status: "new" | "assigned" | "ongoing" | "cancelled" | "completed";
  cancel_reason: string | null;
  cancel_fee: number | null;
  drivers: {
    id: number;
    name: string;
    status: string;
    mobile: string;
    is_woman: boolean;
    experience_years: number | null;
    languages: string[] | null;
    hill_experienced: boolean;
    photo_path: string | null;
    thumb_path: string | null;
  } | null;
}

export async function getBookingByRef(ref: string): Promise<StoredBooking | null> {
  if (!dbEnabled()) return null;
  const res = await rest(`bookings?ref=eq.${encodeURIComponent(ref)}&select=*,drivers!bookings_driver_id_fkey(id,name,mobile,status,is_woman,experience_years,languages,hill_experienced,photo_path,thumb_path)&limit=1`, {
    cache: "no-store",
  });
  const rows = (await res.json()) as StoredBooking[];
  return rows[0] ?? null;
}

/** Cancels only if the booking is still new or assigned. Returns false when nothing changed. */
export async function cancelBooking(ref: string, reason: string, fee: number): Promise<boolean> {
  if (!dbEnabled()) return false;
  const res = await rest(`bookings?ref=eq.${encodeURIComponent(ref)}&status=in.(new,assigned)`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ status: "cancelled", cancel_reason: reason, cancel_fee: fee, cancelled_at: new Date().toISOString() }),
  });
  return ((await res.json()) as unknown[]).length > 0;
}

// ---------- users, OTP, booking history ----------

export interface OtpRow {
  mobile: string;
  code_hash: string;
  expires_at: string;
  attempts: number;
}

export async function putOtp(mobile: string, code_hash: string, expires_at: string): Promise<void> {
  await rest("otps", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ mobile, code_hash, expires_at, attempts: 0 }),
  });
}

export async function getOtp(mobile: string): Promise<OtpRow | null> {
  const res = await rest(`otps?mobile=eq.${encodeURIComponent(mobile)}&limit=1`, { cache: "no-store" });
  return ((await res.json()) as OtpRow[])[0] ?? null;
}

export async function bumpOtp(mobile: string, attempts: number): Promise<void> {
  await rest(`otps?mobile=eq.${encodeURIComponent(mobile)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ attempts }),
  });
}

export async function deleteOtp(mobile: string): Promise<void> {
  if (!dbEnabled()) return;
  await rest(`otps?mobile=eq.${encodeURIComponent(mobile)}`, { method: "DELETE" });
}

export interface UserRow {
  mobile: string;
  name: string | null;
}

/** Creates the user on first login. Returns the user, or null when there is no database. */
export async function upsertUser(mobile: string): Promise<UserRow | null> {
  if (!dbEnabled()) return null;
  await rest("users?on_conflict=mobile", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ mobile }),
  });
  return getUser(mobile);
}

export async function getUser(mobile: string): Promise<UserRow | null> {
  if (!dbEnabled()) return null;
  const res = await rest(`users?mobile=eq.${encodeURIComponent(mobile)}&select=mobile,name&limit=1`, { cache: "no-store" });
  return ((await res.json()) as UserRow[])[0] ?? null;
}

// "Chose Driver at sign-up" is one small row per person in the settings table (no database change needed).
const intentKey = (mobile: string) => `drv_intent_${mobile}`;

export async function getWantsDriver(mobile: string): Promise<boolean> {
  if (!dbEnabled()) return false;
  try {
    const res = await rest(`settings?key=eq.${encodeURIComponent(intentKey(mobile))}&select=key&limit=1`, { cache: "no-store" });
    return ((await res.json()) as unknown[]).length > 0;
  } catch {
    return false;
  }
}

export async function setWantsDriver(mobile: string): Promise<void> {
  if (!dbEnabled()) return;
  await rest("settings?on_conflict=key", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ key: intentKey(mobile), value: true }),
  });
}

/** Back to a customer account. Only for someone who has not sent a driver registration. */
export async function clearWantsDriver(mobile: string): Promise<void> {
  if (!dbEnabled()) return;
  await rest(`settings?key=eq.${encodeURIComponent(intentKey(mobile))}`, { method: "DELETE" });
}

export async function setUserName(mobile: string, name: string): Promise<void> {
  if (!dbEnabled()) return;
  await rest(`users?mobile=eq.${encodeURIComponent(mobile)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ name }),
  });
}

export interface HistoryItem {
  ref: string;
  status: string;
  kind: string;
  start_date: string;
  start_time: string;
  end_date: string | null;
  pickup: string;
  drop_location: string;
  trip_type: string;
  total: number;
  final_total?: number | null;
}

export async function listBookings(mobile: string, page = { offset: 0, limit: 50 }, group?: "active" | "done" | "cancelled"): Promise<HistoryItem[]> {
  if (!dbEnabled()) return [];
  // Active: the running trip first, then the soonest. Done and cancelled: the latest first.
  // Without a group: everything, newest booking first.
  const order =
    group === "active" ? "&status=in.(new,assigned,ongoing)&order=trip_started_at.desc.nullslast,start_date.asc,start_time.asc,ref.asc"
      : group === "done" || group === "cancelled" ? `&status=eq.${group === "done" ? "completed" : "cancelled"}&order=start_date.desc,start_time.desc,ref.desc`
        : "&order=created_at.desc,ref.desc";
  const res = await rest(
    `bookings?user_mobile=eq.${encodeURIComponent(mobile)}${order}&limit=${page.limit + 1}&offset=${page.offset}` +
      `&select=ref,status,kind,trip_type,start_date,start_time,end_date,pickup,drop_location,total,final_total`,
    { cache: "no-store" },
  );
  return (await res.json()) as HistoryItem[];
}

// ---------- driver registration and private files ----------

const BUCKET = "driver-docs";

export async function uploadDoc(path: string, bytes: Uint8Array, mime: string): Promise<void> {
  const res = await fetch(`${url}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: { apikey: key as string, Authorization: `Bearer ${key}`, "Content-Type": mime, "x-upsert": "false" },
    body: bytes as unknown as BodyInit,
  });
  if (!res.ok) throw new Error(`Storage ${res.status}: ${await res.text()}`);
}

export async function downloadDoc(path: string): Promise<Response | null> {
  if (!dbEnabled()) return null;
  const res = await fetch(`${url}/storage/v1/object/${BUCKET}/${path}`, {
    headers: { apikey: key as string, Authorization: `Bearer ${key}` },
    cache: "no-store",
  });
  return res.ok ? res : null;
}

export async function deleteDocs(paths: string[]): Promise<void> {
  if (!dbEnabled() || paths.length === 0) return;
  await fetch(`${url}/storage/v1/object/${BUCKET}`, {
    method: "DELETE",
    headers: { apikey: key as string, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: paths }),
  }).catch(() => undefined);
}

export interface DriverInsert {
  name: string;
  mobile: string;
  is_woman: boolean;
  hill_experienced: boolean;
  dob: string;
  gender: string;
  address: string;
  district: string;
  city: string;
  pincode: string;
  licence_no: string;
  licence_expiry: string;
  aadhaar_last4: string;
  experience_years: number;
  languages: string[];
  gears: string[];
  emergency_mobile: string;
  photo_path: string;
  licence_photo_path: string;
  aadhaar_photo_path?: string;
  thumb_path?: string | null;
  consent_at: string;
}

/** Returns "created" or "exists" (a driver with this mobile is already registered). */
export async function insertDriver(row: DriverInsert): Promise<"created" | "exists" | "licence"> {
  try {
    await rest("drivers", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...row, status: "pending" }) });
    return "created";
  } catch (e) {
    if (/drivers_licence_key/.test(String(e))) return "licence";
    if (/23505|duplicate key/.test(String(e))) return "exists";
    throw e;
  }
}

/** True when some other driver already has this licence number, whatever their status. `licenceNo` is normalised. */
export async function licenceUsed(licenceNo: string, ownId?: number): Promise<boolean> {
  const res = await rest(`drivers?licence_no=eq.${encodeURIComponent(licenceNo)}${ownId ? `&id=neq.${ownId}` : ""}&select=id&limit=1`, { cache: "no-store" });
  return ((await res.json()) as unknown[]).length > 0;
}

export async function getDriverStatus(mobile: string): Promise<{ status: string; rejected_reason: string | null } | null> {
  if (!dbEnabled()) return null;
  const res = await rest(`drivers?mobile=eq.${encodeURIComponent(mobile)}&select=status,rejected_reason&limit=1`, { cache: "no-store" });
  return ((await res.json()) as { status: string; rejected_reason: string | null }[])[0] ?? null;
}

// ---------- live trip, payment, ratings ----------

export interface ApprovedDriver {
  id: number;
  name: string;
}

export async function getApprovedDriver(mobile: string): Promise<ApprovedDriver | null> {
  if (!dbEnabled()) return null;
  const res = await rest(`drivers?mobile=eq.${encodeURIComponent(mobile)}&status=eq.approved&select=id,name&limit=1`, { cache: "no-store" });
  return ((await res.json()) as ApprovedDriver[])[0] ?? null;
}

/** Updates a booking only if it still matches `filter`. Returns false when another update got there first. */
/**
 * Extra record-keeping on a booking. A failure is only logged, so a booking or trip is never blocked by it
 * (for example before the newest schema.sql has been run).
 */
export async function recordOnBooking(ref: string, body: { car_insured_at?: string; vehicle_no?: string; rc_insurance_checked_at?: string; insurance_expiry?: string; insurer?: string; policy_no?: string }): Promise<void> {
  try {
    await patchIf(ref, "ref=not.is.null", body);
  } catch (e) {
    console.error("recordOnBooking failed", ref, e);
  }
}

async function patchIf(ref: string, filter: string, body: object): Promise<boolean> {
  const res = await rest(`bookings?ref=eq.${encodeURIComponent(ref)}&${filter}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(body),
  });
  return ((await res.json()) as unknown[]).length > 0;
}

export async function logTripEvent(ref: string, type: string, at: string): Promise<void> {
  try {
    await rest("trip_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ booking_ref: ref, type, at }) });
  } catch (e) {
    console.error("logTripEvent failed", e);
  }
}

export const startTrip = (ref: string, at: string) => patchIf(ref, "status=eq.assigned", { status: "ongoing", trip_started_at: at });
export const finishTrip = (
  ref: string,
  body: { trip_finished_at: string; final_total: number; final_quote: unknown; trip_inputs: unknown },
) => patchIf(ref, "status=eq.ongoing", { ...body, status: "completed" });
export const markPaid = (ref: string, method: string, at: string) =>
  patchIf(ref, "status=eq.completed&paid_at=is.null", { paid_method: method, paid_at: at });

export interface DriverTripItem {
  ref: string;
  status: string;
  kind: string;
  start_date: string;
  start_time: string;
  pickup: string;
  drop_location: string;
  total: number;
  final_total: number | null;
  name: string;
}

export const TRIP_GROUPS = { active: "assigned,ongoing", completed: "completed", cancelled: "cancelled" } as const;
export type TripGroup = keyof typeof TRIP_GROUPS;

/** Active trips come soonest first; finished and cancelled ones latest first. */
export async function listDriverTrips(driverId: number, group: TripGroup, page = { offset: 0, limit: 50 }): Promise<DriverTripItem[]> {
  const dir = group === "active" ? "asc" : "desc";
  // among the active ones the running trip ("ongoing" sorts after "assigned") comes first
  const first = group === "active" ? "status.desc," : "";
  const res = await rest(
    `bookings?driver_id=eq.${driverId}&status=in.(${TRIP_GROUPS[group]})&order=${first}start_date.${dir},start_time.${dir},ref.${dir}&limit=${page.limit + 1}&offset=${page.offset}` +
      `&select=ref,status,kind,trip_type,start_date,start_time,end_date,pickup,drop_location,total,final_total,name`,
    { cache: "no-store" },
  );
  return (await res.json()) as DriverTripItem[];
}

/** Everything the driver's own numbers are worked out from. */
export async function listDriverStatRows(driverId: number): Promise<StatRow[]> {
  const res = await rest(
    `bookings?driver_id=eq.${driverId}&status=in.(assigned,completed)&order=start_date.desc&limit=1000` +
      `&select=status,start_date,final_total,paid_at,trip_started_at,trip_finished_at`,
    { cache: "no-store" },
  );
  return (await res.json()) as StatRow[];
}

export async function countDriverTrips(driverId: number, group: TripGroup): Promise<number> {
  const res = await rest(`bookings?driver_id=eq.${driverId}&status=in.(${TRIP_GROUPS[group]})&select=id`, {
    headers: { Prefer: "count=exact", Range: "0-0" },
    cache: "no-store",
  });
  return Number(res.headers.get("content-range")?.split("/")[1] ?? 0) || 0;
}

export async function countCompletedTrips(driverId: number): Promise<number> {
  const res = await rest(`bookings?driver_id=eq.${driverId}&status=eq.completed&select=id`, {
    headers: { Prefer: "count=exact", Range: "0-0" },
    cache: "no-store",
  });
  const total = /\/(\d+)$/.exec(res.headers.get("content-range") ?? "")?.[1];
  return total ? Number(total) : 0;
}

export interface RatingInsert {
  booking_id: number;
  driver_id: number;
  user_mobile: string;
  safety: number;
  punctuality: number;
  behaviour: number;
  car_care: number;
  overall: number;
  comment: string | null;
}

/** Returns false when this booking was already rated. */
export async function insertRating(r: RatingInsert): Promise<boolean> {
  try {
    await rest("ratings", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(r) });
    return true;
  } catch (e) {
    if (/23505|duplicate key/.test(String(e))) return false;
    throw e;
  }
}

export async function getRatingForBooking(bookingId: number): Promise<{ overall: number } | null> {
  const res = await rest(`ratings?booking_id=eq.${bookingId}&select=overall&limit=1`, { cache: "no-store" });
  return ((await res.json()) as { overall: number }[])[0] ?? null;
}

/** The 200 most recent visible ratings of a driver. */
export async function listDriverRatings(driverId: number) {
  const res = await rest(
    `ratings?driver_id=eq.${driverId}&hidden=eq.false&order=created_at.desc&limit=200&select=safety,punctuality,behaviour,car_care,overall,comment,created_at`,
    { cache: "no-store" },
  );
  return (await res.json()) as import("./rating.ts").RatingRow[];
}

// ---------- a driver's own record ----------
export interface DriverSelf {
  id: number; status: string; rejected_reason: string | null;
  dob: string; gender: string; address: string; district: string; city: string; pincode: string;
  licence_no: string; licence_expiry: string; aadhaar_last4: string; experience_years: number;
  languages: string[]; gears: string[]; hill_experienced: boolean; emergency_mobile: string;
  photo_path: string; licence_photo_path: string; aadhaar_photo_path: string | null; thumb_path: string | null;
}
export async function getDriverSelf(mobile: string): Promise<DriverSelf | null> {
  if (!dbEnabled()) return null;
  const res = await rest(`drivers?mobile=eq.${encodeURIComponent(mobile)}&select=id,status,rejected_reason,dob,gender,address,district,city,pincode,licence_no,licence_expiry,aadhaar_last4,experience_years,languages,gears,hill_experienced,emergency_mobile,photo_path,licence_photo_path,aadhaar_photo_path,thumb_path&limit=1`, { cache: "no-store" });
  return ((await res.json()) as DriverSelf[])[0] ?? null;
}
/** Updates the driver's row only while it still has one of the allowed statuses. */
export async function patchDriverIf(id: number, statuses: string[], body: object): Promise<boolean> {
  const res = await rest(`drivers?id=eq.${id}&status=in.(${statuses.join(",")})`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
  return ((await res.json()) as unknown[]).length > 0;
}
