import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { listAdmins, upsertAdmin } from "@/lib/adminDb";
import { parseAdmin } from "@/lib/adminConfig";
import { getDistricts } from "@/lib/config";

export async function GET(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  return NextResponse.json({ admins: await listAdmins() }, { headers: { "Cache-Control": "no-store" } });
}

/** Adds or changes an admin by mobile number. active=false removes access at once. Only super admins can do this. */
export async function POST(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const r = parseAdmin(await req.json().catch(() => null), await getDistricts());
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  const v = r.value;
  // Nobody can lock themselves out or demote themselves by mistake.
  if (v.mobile === a.mobile && (!v.active || v.role !== "super")) return NextResponse.json({ error: "CANNOT_CHANGE_SELF" }, { status: 400 });
  await upsertAdmin({ mobile: v.mobile, name: v.name, role: v.role, districts: v.districts, can_view_docs: v.canViewDocs, active: v.active });
  await logAdminAction(a.mobile, v.active ? "admin_save" : "admin_disable", v.mobile, { role: v.role, districts: v.districts, canViewDocs: v.canViewDocs });
  return NextResponse.json({ ok: true });
}
