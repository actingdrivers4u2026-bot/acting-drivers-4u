import { NextResponse } from "next/server";
import { SELF_EDIT_STATUSES } from "./driver.ts";
import { getApprovedDriver, getBookingByRef, getDriverSelf, dbEnabled, type ApprovedDriver, type StoredBooking } from "./db.ts";
import { getSession } from "./session.ts";

type Fail = { res: Response };
type Ok = { driver: ApprovedDriver; mobile: string };

/** The logged-in, approved driver, or a ready error response. */
export async function requireDriver(req: Request): Promise<Ok | Fail> {
  const s = await getSession(req);
  if (!s) return { res: NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 }) };
  if (!dbEnabled()) return { res: NextResponse.json({ error: "NO_DB" }, { status: 503 }) };
  const driver = await getApprovedDriver(s.mobile);
  if (!driver) return { res: NextResponse.json({ error: "NOT_A_DRIVER" }, { status: 403 }) };
  return { driver, mobile: s.mobile };
}

/** The logged-in driver who may edit their own record (not only approved ones), or a ready error response. */
export async function requireEditableDriver(req: Request): Promise<Fail | { id: number; mobile: string }> {
  const s = await getSession(req);
  if (!s) return { res: NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 }) };
  if (!dbEnabled()) return { res: NextResponse.json({ error: "NO_DB" }, { status: 503 }) };
  const me = await getDriverSelf(s.mobile);
  if (!me || !SELF_EDIT_STATUSES.includes(me.status)) return { res: NextResponse.json({ error: "NOT_EDITABLE" }, { status: 403 }) };
  return { id: me.id, mobile: s.mobile };
}

/** A booking that is assigned to this driver. Same answer whether it does not exist or belongs to someone else. */
export async function requireOwnBooking(req: Request, ref: string): Promise<(Ok & { b: StoredBooking }) | Fail> {
  const d = await requireDriver(req);
  if ("res" in d) return d;
  const b = /^AD[A-Z0-9]{6}$/.test(ref) ? await getBookingByRef(ref) : null;
  if (!b || b.driver_id !== d.driver.id) return { res: NextResponse.json({ error: "NOT_FOUND" }, { status: 404 }) };
  return { ...d, b };
}
