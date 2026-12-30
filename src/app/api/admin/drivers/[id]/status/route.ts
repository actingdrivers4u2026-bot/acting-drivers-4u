import { licenceUsed } from "@/lib/db";
import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { addNote, getDriverFull, hasOngoingTrip, releaseFutureBookings, setDriverStatus } from "@/lib/adminDb";
import { inScope } from "@/lib/adminScope";
import { driverLang, notify } from "@/lib/notify";

// Only an approved driver can be given trips. Any driver who is not rejected can be put on hold with a message.
const ALLOWED: Record<string, string[]> = {
  pending: ["approved", "rejected", "needs_update", "hold"],
  approved: ["suspended", "needs_update", "hold"],
  needs_update: ["approved", "rejected", "hold"],
  suspended: ["approved", "hold"],
  hold: ["approved", "rejected", "suspended"],
  rejected: ["approved"],
};

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin(req);
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const body = (await req.json().catch(() => ({}))) as { status?: unknown; reason?: unknown };
  const status = typeof body.status === "string" ? body.status : "";
  const reason = typeof body.reason === "string" ? body.reason.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 200) : "";
  const d = Number.isInteger(id) && id > 0 ? await getDriverFull(id) : null;
  if (!d || !inScope(a, d.district)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (!(ALLOWED[d.status] ?? []).includes(status)) return NextResponse.json({ error: "NOT_ALLOWED" }, { status: 409 });
  if ((status === "rejected" || status === "suspended" || status === "needs_update" || status === "hold") && reason.length < 3) return NextResponse.json({ error: "REASON_REQUIRED" }, { status: 400 });
  // A driver in the middle of a trip must still be able to finish it.
  // a second account on the same licence is never approved
  const licence = (d as { licence_no?: string | null }).licence_no;
  if (status === "approved" && licence && (await licenceUsed(licence, id))) return NextResponse.json({ error: "LICENCE_USED" }, { status: 409 });
  if (status === "hold" && (await hasOngoingTrip(id))) return NextResponse.json({ error: "TRIP_IN_PROGRESS" }, { status: 409 });
  if (!(await setDriverStatus(id, status, status === "approved" ? null : reason))) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (status !== "approved") await addNote(id, (status === "needs_update" ? "Please update: " : status === "rejected" ? "Rejected: " : status === "hold" ? "Put on hold: " : "Suspended: ") + reason, a.mobile);
  const released = status === "suspended" || status === "hold" ? await releaseFutureBookings(id) : 0;
  notify([{ mobile: d.mobile, kind: "driver_status", lang: driverLang(d.languages as string[] | null), input: { status, reason }, url: status === "approved" ? "/driver" : "/driver/register" }]);
  await logAdminAction(a.mobile, `driver_${status}`, String(id), { name: d.name, reason: reason || null, releasedBookings: released });
  return NextResponse.json({ ok: true, status, releasedBookings: released });
}
