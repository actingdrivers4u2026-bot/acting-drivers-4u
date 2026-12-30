import { NextResponse } from "next/server";
import { isAdminMobile } from "@/lib/admin";
import { clearWantsDriver, getDriverSelf, getDriverStatus, getUser, getWantsDriver, patchDriverIf, setUserName, setWantsDriver } from "@/lib/db";
import { SELF_EDIT_STATUSES } from "@/lib/driver";
import { SESSION_COOKIE, SESSION_DAYS, cookieOptions, createSession, getSession } from "@/lib/session";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ user: null }, { headers: noStore });
  // asked together, as this runs every time the app is opened
  const [saved, driver, isAdmin] = await Promise.all([getUser(s.mobile).catch(() => null), getDriverStatus(s.mobile).catch(() => null), isAdminMobile(s.mobile)]);
  // The saved name wins over the one in the cookie: it may have been changed on another device.
  const name = saved?.name ?? s.name ?? null;
  // "incomplete": chose Driver at sign-up and has not yet sent the registration for review.
  const driverStatus = driver?.status ?? ((await getWantsDriver(s.mobile)) ? "incomplete" : null);
  const res = NextResponse.json({ user: { mobile: s.mobile, name, isAdmin, isDriver: driverStatus === "approved", driverStatus } }, { headers: noStore });
  // Every time the app is opened the login runs for another SESSION_DAYS, so only someone who stays away that long is logged out.
  res.cookies.set(SESSION_COOKIE, await createSession(s.mobile, name), cookieOptions(SESSION_DAYS * 86400));
  return res;
}

/** Saves the name (first registration step, or later from Profile). */
export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { name?: unknown; role?: unknown };
  // "Register as a driver" in Profile.
  if (body.role === "driver" && body.name === undefined) {
    if (!(await getDriverSelf(s.mobile))) await setWantsDriver(s.mobile);
    return NextResponse.json({ ok: true });
  }
  // "I am not a driver": possible until the registration is sent.
  if (body.role === "customer" && body.name === undefined) {
    if (await getDriverSelf(s.mobile)) return NextResponse.json({ error: "NOT_EDITABLE" }, { status: 403 });
    await clearWantsDriver(s.mobile);
    return NextResponse.json({ ok: true });
  }
  const name =
    typeof body.name === "string" ? body.name.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) : "";
  if (name.length < 2) return NextResponse.json({ error: "INVALID_NAME" }, { status: 400 });
  const driver = await getDriverSelf(s.mobile).catch(() => null);
  if (driver && !SELF_EDIT_STATUSES.includes(driver.status)) return NextResponse.json({ error: "NOT_EDITABLE" }, { status: 403 });
  await setUserName(s.mobile, name);
  if (body.role === "driver" && body.name !== undefined && !driver && !(await isAdminMobile(s.mobile))) await setWantsDriver(s.mobile);
  if (driver) await patchDriverIf(driver.id, SELF_EDIT_STATUSES, { name });
  const res = NextResponse.json({ ok: true, name });
  // The name lives in the login cookie too, so bookings get it even without a database.
  res.cookies.set(SESSION_COOKIE, await createSession(s.mobile, name), cookieOptions(SESSION_DAYS * 86400));
  return res;
}
