import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { waiting } from "@/lib/leads";
import { allLeads, readLead, saveLead } from "@/lib/leadsDb";

export async function GET(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const now = Date.now();
  const items = (await allLeads()).filter((l) => waiting(l, now)).sort((x, y) => y.at.localeCompare(x.at));
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}

/** Marks one person as called. */
export async function POST(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const { mobile } = (await req.json().catch(() => ({}))) as { mobile?: unknown };
  const lead = typeof mobile === "string" && /^\d{10}$/.test(mobile) ? await readLead(mobile) : null;
  if (!lead) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  await saveLead(mobile as string, { ...lead, calledAt: new Date().toISOString() });
  await logAdminAction(a.mobile, "lead_called", null, { mobile });
  return NextResponse.json({ ok: true });
}
