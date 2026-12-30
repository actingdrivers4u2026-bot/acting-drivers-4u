import { NextResponse } from "next/server";
import { isAdminMobile } from "@/lib/admin";
import { dbEnabled, getDriverStatus, getWantsDriver } from "@/lib/db";
import { mergeLead } from "@/lib/leads";
import { readLead, saveLead } from "@/lib/leadsDb";
import { allow } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";

/** A logged-in customer looked at booking something. Always answers ok: it must never get in their way. */
export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s || !dbEnabled() || !allow("lead:" + s.mobile, 60, 3_600_000)) return NextResponse.json({ ok: true });
  try {
    const [admin, driver, wants] = await Promise.all([isAdminMobile(s.mobile), getDriverStatus(s.mobile), getWantsDriver(s.mobile)]);
    if (!admin && !driver && !wants) {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const lead = mergeLead(await readLead(s.mobile), body, new Date().toISOString());
      if (lead) await saveLead(s.mobile, lead);
    }
  } catch (e) {
    console.error("lead not saved", e);
  }
  return NextResponse.json({ ok: true });
}
