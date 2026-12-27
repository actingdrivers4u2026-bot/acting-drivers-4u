import { NextResponse } from "next/server";
import { dbEnabled } from "./db.ts";
import { getAdminRow, logAdminAction } from "./adminDb.ts";
import type { AdminCtx } from "./adminScope.ts";
import { otpMode } from "./otp.ts";
import { getSession } from "./session.ts";

export { logAdminAction };

const superMobiles = () => (process.env.SUPER_ADMIN_MOBILES ?? "").split(",").map((s) => s.trim()).filter((s) => /^[6-9]\d{9}$/.test(s));

/**
 * The logged-in admin, or a ready error response.
 * Super admins come from SUPER_ADMIN_MOBILES (so you can never lock yourself out); other admins from the admins table.
 * In production the fixed test OTP is refused for admins unless ADMIN_ALLOW_FIXED_OTP=true is set on purpose.
 */
export async function requireAdmin(req: Request, opts: { superOnly?: boolean; docs?: boolean } = {}): Promise<AdminCtx | { res: Response }> {
  const fail = (error: string, status: number) => ({ res: NextResponse.json({ error }, { status }) });
  const s = await getSession(req);
  if (!s) return fail("NOT_LOGGED_IN", 401);
  if (!dbEnabled()) return fail("NO_DB", 503);
  if (otpMode() === "fixed" && process.env.NODE_ENV === "production" && process.env.ADMIN_ALLOW_FIXED_OTP !== "true") {
    return fail("ADMIN_NEEDS_REAL_OTP", 403);
  }
  let ctx: AdminCtx | null = null;
  if (superMobiles().includes(s.mobile)) {
    ctx = { mobile: s.mobile, name: s.name ?? "Super admin", role: "super", districts: [], canViewDocs: true };
  } else {
    const row = await getAdminRow(s.mobile);
    if (row) ctx = { mobile: row.mobile, name: row.name, role: row.role, districts: row.districts ?? [], canViewDocs: row.can_view_docs };
  }
  if (!ctx) return fail("NOT_ADMIN", 403);
  if (opts.superOnly && ctx.role !== "super") return fail("SUPER_ONLY", 403);
  if (opts.docs && !ctx.canViewDocs) return fail("NO_DOCS_ACCESS", 403);
  return ctx;
}

/** Used only to show or hide the "Admin panel" link. Real access is always checked by requireAdmin. */
export async function isAdminMobile(mobile: string): Promise<boolean> {
  if (superMobiles().includes(mobile)) return true;
  if (!dbEnabled()) return false;
  try { return !!(await getAdminRow(mobile)); } catch { return false; }
}
