// Database calls used only by the admin API. Every list is filtered by the admin's districts here and again in the route.
import { cached } from "./cache.ts";
import { PLACE_RE } from "./placeSearch.ts";
import { allPages, chunks } from "./paging.ts";
import { countPeople, notRegistered } from "./people.ts";
import { rest, getBookingByRef } from "./db.ts";
import { scopeFilter, type AdminCtx } from "./adminScope.ts";
import { driverConflict, type WindowBooking } from "./adminRules.ts";
import { cancelRecords, onWatch, WATCH_DAYS, type CancelRecord, type CancelRow } from "./cancelWatch.ts";
import { getDicts } from "./config.ts";
import { NO_STATS, type DriverStats } from "./driverScore.ts";
import { NO_DUES } from "./commission.ts";
import { duesFor } from "./commissionDb.ts";
import { dutyOf } from "./duty.ts";
import { todayLocal } from "./time.ts";
import type { PricingConfig } from "./pricing/engine.ts";

const enc = encodeURIComponent;
const json = async <T>(r: Response) => (await r.json()) as T;

export interface AdminRow {
  mobile: string;
  name: string;
  role: "super" | "admin" | "area";
  districts: string[];
  can_view_docs: boolean;
  active: boolean;
}

export async function getAdminRow(mobile: string): Promise<AdminRow | null> {
  const r = await rest(`admins?mobile=eq.${enc(mobile)}&active=eq.true&limit=1`, { cache: "no-store" });
  return (await json<AdminRow[]>(r))[0] ?? null;
}
export async function listAdmins(): Promise<AdminRow[]> {
  return json<AdminRow[]>(await rest("admins?order=created_at.asc&limit=200", { cache: "no-store" }));
}
export async function upsertAdmin(a: { mobile: string; name: string; role: string; districts: string[]; can_view_docs: boolean; active: boolean }) {
  await rest("admins?on_conflict=mobile", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(a) });
}

export async function logAdminAction(admin: string, action: string, target: string | null, detail?: unknown) {
  try {
    await rest("admin_actions", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ admin_mobile: admin, action, target, detail: detail ?? null }) });
  } catch (e) {
    console.error("logAdminAction failed", e);
  }
}
export async function listActions(limit = 100) {
  return json<{ admin_mobile: string; action: string; target: string | null; detail: unknown; at: string }[]>(
    await rest(`admin_actions?order=at.desc&limit=${limit}`, { cache: "no-store" }),
  );
}

export interface BookingListItem {
  ref: string;
  status: string;
  kind: string;
  district: string | null;
  start_date: string;
  start_time: string;
  pickup: string;
  drop_location: string;
  name: string;
  mobile: string;
  total: number;
  final_total: number | null;
  driver_id: number | null;
  drivers: { name: string } | null;
}

export async function listBookings(a: AdminCtx, f: { status?: string; q?: string; district?: string }, page = { offset: 0, limit: 100 }): Promise<BookingListItem[]> {
  let url = `bookings?order=start_date.desc,start_time.desc,ref.desc&limit=${page.limit + 1}&offset=${page.offset}&select=ref,status,kind,trip_type,district,start_date,start_time,end_date,pickup,drop_location,name,mobile,total,final_total,driver_id,drivers!bookings_driver_id_fkey(name)`;
  if (f.status && /^(new|assigned|ongoing|completed|cancelled)$/.test(f.status)) url += `&status=eq.${f.status}`;
  if (f.district && PLACE_RE.test(f.district)) url += `&district=eq.${enc(f.district)}`;
  const q = (f.q ?? "").replace(/[^A-Za-z0-9 ]/g, "").trim().slice(0, 20);
  if (q) url += `&or=(ref.ilike.*${enc(q)}*,mobile.ilike.*${enc(q)}*,name.ilike.*${enc(q)}*)`;
  return json<BookingListItem[]>(await rest(url + scopeFilter(a), { cache: "no-store" }));
}

export async function listEvents(ref: string) {
  return json<{ type: string; at: string }[]>(await rest(`trip_events?booking_ref=eq.${enc(ref)}&order=at.asc&limit=200&select=type,at`, { cache: "no-store" }));
}
export async function getRatingFull(bookingId: number) {
  const r = await rest(`ratings?booking_id=eq.${bookingId}&select=safety,punctuality,behaviour,car_care,overall,comment,hidden&limit=1`, { cache: "no-store" });
  return (await json<Record<string, unknown>[]>(r))[0] ?? null;
}

export interface DriverListItem {
  id: number;
  name: string;
  mobile: string;
  district: string | null;
  city: string | null;
  status: string;
  is_woman: boolean;
  hill_experienced: boolean;
  gears: string[] | null;
  experience_years: number | null;
  created_at: string;
}
const DRIVER_COLS = "id,name,mobile,district,city,status,is_woman,hill_experienced,gears,experience_years,created_at,licence_expiry";
/** Extra columns used only to find the nearest driver. */
const NEAR_COLS = ",pincode,base_lat,base_lng";

export async function listDrivers(a: AdminCtx, f: { status?: string; district?: string }, page = { offset: 0, limit: 200 }): Promise<DriverListItem[]> {
  let url = `drivers?order=created_at.desc,id.desc&limit=${page.limit + 1}&offset=${page.offset}&select=${DRIVER_COLS}`;
  if (f.status && /^(pending|approved|rejected|suspended|needs_update|hold)$/.test(f.status)) url += `&status=eq.${f.status}`;
  if (f.district && PLACE_RE.test(f.district)) url += `&district=eq.${enc(f.district)}`;
  return json<DriverListItem[]>(await rest(url + scopeFilter(a), { cache: "no-store" }));
}

export async function getDriverFull(id: number) {
  const r = await rest(
    `drivers?id=eq.${id}&select=${DRIVER_COLS},dob,gender,address,pincode,licence_no,licence_expiry,aadhaar_last4,languages,emergency_mobile,rejected_reason,consent_at,photo_path,licence_photo_path,aadhaar_photo_path&limit=1`,
    { cache: "no-store" },
  );
  return (await json<(DriverListItem & Record<string, unknown>)[]>(r))[0] ?? null;
}

/** Customer cancellations after a driver was assigned, for the last 90 days. */
export async function driverCancelRecords(): Promise<Map<number, CancelRecord>> {
  const since = new Date(Date.now() - WATCH_DAYS * 86400000).toISOString();
  const rows = await allPages(async (offset, limit) =>
    json<CancelRow[]>(await rest(`bookings?status=eq.cancelled&driver_id=not.is.null&cancelled_at=gte.${since}&select=driver_id,cancel_reason,user_mobile&order=ref.asc&limit=${limit}&offset=${offset}`, { cache: "no-store" })),
  );
  return cancelRecords(rows, ((await getDicts()).en.cancelReasons ?? []) as string[]);
}

/** Ratings and trips of the last 90 days, per driver. */
export async function driverStats(): Promise<Map<number, DriverStats>> {
  const ago = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
  const read = <T>(path: string) => allPages(async (offset, limit) => json<T[]>(await rest(`${path}&order=id.asc&limit=${limit}&offset=${offset}`, { cache: "no-store" })));
  const [ratings, trips] = await Promise.all([
    read<{ driver_id: number; overall: number }>(`ratings?created_at=gte.${ago(WATCH_DAYS)}&select=driver_id,overall`),
    read<{ driver_id: number; status: string; start_date: string }>(`bookings?status=in.(assigned,ongoing,completed)&driver_id=not.is.null&start_date=gte.${ago(WATCH_DAYS).slice(0, 10)}&select=driver_id,status,start_date`),
  ]);
  const out = new Map<number, DriverStats>();
  const of = (id: number) => out.get(id) ?? out.set(id, { ...NO_STATS }).get(id)!;
  for (const r of ratings) { const s = of(r.driver_id); s.ratings++; s.ratingSum += r.overall; }
  const week = ago(7).slice(0, 10);
  for (const t of trips) {
    const s = of(t.driver_id);
    if (t.status === "completed") s.done++;
    if (t.start_date >= week) s.week++;
  }
  return out;
}

/** Drivers who owe commission, most first. */
export async function listDueDrivers(a: AdminCtx) {
  const dues = await duesFor();
  const ids = [...dues].filter(([, x]) => x.due > 0).map(([id]) => id);
  const parts = await Promise.all(chunks(ids, 200).map(async (part) => json<DriverListItem[]>(await rest(`drivers?id=in.(${part.join(",")})&select=${DRIVER_COLS}${scopeFilter(a)}`, { cache: "no-store" }))));
  return parts.flat().map((d) => ({ ...d, dues: dues.get(d.id)! })).sort((x, y) => y.dues.due - x.dues.due);
}

/** Drivers the office should call, worst first. */
export async function listWatchDrivers(a: AdminCtx) {
  const records = await driverCancelRecords();
  const ids = [...records].filter(([, r]) => onWatch(r)).map(([id]) => id);
  const parts = await Promise.all(chunks(ids, 200).map(async (part) => json<DriverListItem[]>(await rest(`drivers?id=in.(${part.join(",")})&select=${DRIVER_COLS}${scopeFilter(a)}`, { cache: "no-store" }))));
  return parts.flat().map((d) => ({ ...d, cancels: records.get(d.id)! })).sort((x, y) => y.cancels.asked - x.cancels.asked || y.cancels.count - x.cancels.count);
}

const WCOLS = "ref,status,kind,start_date,start_time,end_date,hours,driver_id";

/** Active trips and upcoming assigned trips of these drivers, used to find clashes. */
async function loadWindows(ids: number[]) {
  const parts = await Promise.all(
    chunks(ids, 200).map((part) =>
      allPages(async (offset, limit) =>
        json<(WindowBooking & { driver_id: number })[]>(
          await rest(`bookings?driver_id=in.(${part.join(",")})&status=in.(assigned,ongoing)&select=${WCOLS}&order=ref.asc&limit=${limit}&offset=${offset}`, { cache: "no-store" }),
        ),
      ),
    ),
  );
  return parts.flat();
}

/** Approved drivers an admin may pick from. Each one carries a `conflict` when a trip blocks the new booking. */
export async function candidateDrivers(a: AdminCtx, cfg: PricingConfig, target: WindowBooking) {
  // every approved driver: the nearest one may be anywhere in the alphabet
  const drivers = await allPages(async (offset, limit) =>
    json<DriverListItem[]>(await rest(`drivers?status=eq.approved&order=name.asc,id.asc&limit=${limit}&offset=${offset}&select=${DRIVER_COLS}${NEAR_COLS}${scopeFilter(a)}`, { cache: "no-store" })),
  );
  const ids = drivers.map((d) => d.id);
  const [wins, records, stats, dues] = await Promise.all([loadWindows(ids), driverCancelRecords(), driverStats(), duesFor(ids)]);
  const today = todayLocal(cfg);
  const now = Date.now();
  const byDriver = new Map<number, WindowBooking[]>();
  for (const w of wins) byDriver.set(w.driver_id, [...(byDriver.get(w.driver_id) ?? []), w]);
  // the dot comes from the same trips that were read for clashes
  return drivers.map((d) => ({ ...d, duty: dutyOf(byDriver.get(d.id) ?? [], today), cancels: records.get(d.id) ?? null, stats: stats.get(d.id) ?? NO_STATS, dues: dues.get(d.id) ?? NO_DUES, conflict: driverConflict(cfg, target, byDriver.get(d.id) ?? [], now) }));
}

/** Same check for one driver, used again at the moment of assigning. */
export async function conflictFor(cfg: PricingConfig, driverId: number, target: WindowBooking) {
  return driverConflict(cfg, target, await loadWindows([driverId]), Date.now());
}

async function patch(path: string, body: object): Promise<number> {
  const r = await rest(path, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
  return (await json<unknown[]>(r)).length;
}

export const assignDriver = async (ref: string, driverId: number) =>
  (await patch(`bookings?ref=eq.${enc(ref)}&status=in.(new,assigned)`, { driver_id: driverId, status: "assigned" })) > 0;

/** Takes the driver off a trip that has not started, so the booking is "new" again. */
export const unassignDriver = async (ref: string) =>
  (await patch(`bookings?ref=eq.${enc(ref)}&status=eq.assigned`, { driver_id: null, status: "new" })) > 0;

export const hasOngoingTrip = async (driverId: number) =>
  (await json<unknown[]>(await rest(`bookings?driver_id=eq.${driverId}&status=eq.ongoing&select=id&limit=1`, { cache: "no-store" }))).length > 0;

export const setDriverStatus = async (id: number, status: string, reason: string | null) =>
  (await patch(`drivers?id=eq.${id}`, { status, rejected_reason: reason })) > 0;

/** Bookings of a suspended driver that have not started go back to "new" so someone reassigns them. */
export const releaseFutureBookings = (driverId: number) =>
  patch(`bookings?driver_id=eq.${driverId}&status=eq.assigned`, { driver_id: null, status: "new" });

/** Reads a setting straight from the database (no cache), so two quick edits never overwrite each other. */
export async function freshSetting<T>(key: string): Promise<T | null> {
  const r = await rest(`settings?key=eq.${enc(key)}&select=value&limit=1`, { cache: "no-store" });
  return (await json<{ value: T }[]>(r))[0]?.value ?? null;
}

export async function saveSetting(key: string, value: unknown) {
  await rest("settings?on_conflict=key", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ key, value, updated_at: new Date().toISOString() }) });
}

export { getBookingByRef };

// ---------- feedback notes ----------
export interface NoteRow { id: number; message: string; by_mobile: string; created_at: string }
export async function addNote(driverId: number, message: string, by: string) {
  await rest("driver_notes", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ driver_id: driverId, message, by_mobile: by }) });
}
export async function listNotes(driverId: number, limit = 20) {
  return json<NoteRow[]>(await rest(`driver_notes?driver_id=eq.${driverId}&order=created_at.desc&limit=${limit}&select=id,message,by_mobile,created_at`, { cache: "no-store" }));
}

// ---------- dashboard ----------
async function count(path: string, col = "id"): Promise<number> {
  const r = await rest(path + (path.includes("?") ? "&" : "?") + `select=${col}&limit=1`, { headers: { Prefer: "count=exact" }, cache: "no-store" });
  const m = /\/(\d+)$/.exec(r.headers.get("content-range") ?? "");
  return m ? Number(m[1]) : 0;
}

/** One column from every row, a thousand at a time (the most the database returns in one go). */
async function column(path: string, col: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const rows = await json<Record<string, string>[]>(await rest(`${path}${path.includes("?") ? "&" : "?"}select=${col}&order=${col}.asc&limit=1000&offset=${offset}`, { cache: "no-store" }));
    out.push(...rows.map((r) => r[col]));
    if (rows.length < 1000) return out;
  }
}

/** Every mobile number needed to tell customers, drivers and admins apart. */
async function peopleMobiles() {
  const superAdmins = (process.env.SUPER_ADMIN_MOBILES ?? "").split(",").map((s) => s.trim());
  const [users, registered, intents, admins] = await Promise.all([
    column("users", "mobile"),
    column("drivers", "mobile"),
    column("settings?key=like.drv_intent_*", "key"),
    column("admins?active=eq.true", "mobile"),
  ]);
  return { users, registered, wanting: intents.map((k) => k.slice("drv_intent_".length)), admins: [...superAdmins, ...admins] };
}

async function peopleCounts(a: AdminCtx) {
  const p = await peopleMobiles();
  const all = countPeople(p.users, p.registered, p.wanting, p.admins);
  // An area admin sees only the drivers of their districts; those not yet submitted have no district.
  if (a.role !== "area") return all;
  return { customers: all.customers, drivers: await count(`drivers?mobile=not.is.null${scopeFilter(a)}`), notSubmitted: 0 };
}

/** Name and mobile of drivers who have not registered, so someone can call them. Not for area admins (no district yet). */
export async function listNotRegistered(a: AdminCtx, page: { offset: number; limit: number }) {
  if (a.role === "area") return [];
  const p = await peopleMobiles();
  const mobiles = notRegistered(p.wanting, p.registered, p.admins).sort().slice(page.offset, page.offset + page.limit + 1);
  if (!mobiles.length) return [];
  const users = await json<{ mobile: string; name: string | null }[]>(await rest(`users?mobile=in.(${mobiles.map(enc).join(",")})&select=mobile,name`, { cache: "no-store" }));
  return mobiles.map((mobile) => ({ id: Number(mobile), mobile, name: users.find((u) => u.mobile === mobile)?.name ?? "" }));
}

/** The tiles may be up to a minute old: every open dashboard asks twice a minute, and these counts read whole tables. */
export const dashboardStats = (a: AdminCtx, today: string, monthAgo: string) =>
  cached(`stats:${a.role}:${today}:${scopeFilter(a)}`, 60_000, () => readStats(a, today, monthAgo));

async function readStats(a: AdminCtx, today: string, monthAgo: string) {
  const sf = scopeFilter(a);
  const bc = (q: string) => count(`bookings?${q}${sf}`);
  const dc = (q: string) => count(`drivers?${q}${sf}`);
  const [people, bNew, bAssigned, bOngoing, bDone, bCancelled, bToday, dPending, dApproved, dSuspended, dNeeds, dRejected, dHold] = await Promise.all([
    peopleCounts(a),
    bc("status=eq.new"), bc("status=eq.assigned"), bc("status=eq.ongoing"), bc("status=eq.completed"), bc("status=eq.cancelled"),
    bc(`start_date=eq.${today}&status=neq.cancelled`),
    dc("status=eq.pending"), dc("status=eq.approved"), dc("status=eq.suspended"), dc("status=eq.needs_update"), dc("status=eq.rejected"), dc("status=eq.hold"),
  ]);
  const recent = await allPages(async (offset, limit) =>
    json<{ final_total: number | null }[]>(await rest(`bookings?status=eq.completed&start_date=gte.${monthAgo}&select=final_total&order=id.asc&limit=${limit}&offset=${offset}${sf}`, { cache: "no-store" })),
  );
  return {
    people,
    bookings: { new: bNew, assigned: bAssigned, ongoing: bOngoing, completed: bDone, cancelled: bCancelled, today: bToday },
    drivers: { pending: dPending, approved: dApproved, suspended: dSuspended, needs_update: dNeeds, rejected: dRejected, hold: dHold },
    last30: { trips: recent.length, billed: recent.reduce((t, r) => t + (r.final_total ?? 0), 0) },
  };
}

/** Trips running right now. */
export async function liveTrips(a: AdminCtx) {
  return json<{ ref: string; status: string; kind: string; district: string | null; name: string; mobile: string; pickup: string; drop_location: string;
    trip_started_at: string | null; drivers: { name: string; mobile: string } | null }[]>(
    await rest(`bookings?status=eq.ongoing&order=trip_started_at.asc&limit=100&select=ref,status,kind,district,name,mobile,pickup,drop_location,trip_started_at,drivers!bookings_driver_id_fkey(name,mobile)${scopeFilter(a)}`, { cache: "no-store" }),
  );
}

/** Upcoming bookings still without a driver, soonest first. */
export async function unassignedSoon(a: AdminCtx) {
  return json<{ ref: string; district: string | null; start_date: string; start_time: string; name: string; pickup: string }[]>(
    await rest(`bookings?status=eq.new&order=start_date.asc,start_time.asc&limit=20&select=ref,district,start_date,start_time,name,pickup${scopeFilter(a)}`, { cache: "no-store" }),
  );
}
