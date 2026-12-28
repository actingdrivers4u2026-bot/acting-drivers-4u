import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { getDriverFull } from "@/lib/adminDb";
import { addPayment, duesFor } from "@/lib/commissionDb";

/** The super admin records money received from a driver. The record is kept; the amount due goes down by it. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const d = Number.isInteger(id) && id > 0 ? await getDriverFull(id) : null;
  if (!d) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { amount?: unknown; note?: unknown };
  const amount = typeof body.amount === "number" && Number.isFinite(body.amount) ? Math.round(body.amount) : 0;
  const due = (await duesFor([id])).get(id)?.due ?? 0;
  if (amount <= 0 || amount > due) return NextResponse.json({ error: "INVALID_AMOUNT" }, { status: 400 });
  const note = typeof body.note === "string" ? body.note.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 100) : "";
  await addPayment(id, amount, note, a.mobile);
  await logAdminAction(a.mobile, "commission_received", null, { driverId: id, amount, note });
  return NextResponse.json({ ok: true });
}
