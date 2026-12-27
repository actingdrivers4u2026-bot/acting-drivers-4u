import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { addNote, getDriverFull, listNotes } from "@/lib/adminDb";
import { inScope } from "@/lib/adminScope";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin(req);
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const d = Number.isInteger(id) && id > 0 ? await getDriverFull(id) : null;
  if (!d || !inScope(a, d.district)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ notes: await listNotes(id) }, { headers: { "Cache-Control": "no-store" } });
}

/** Sends feedback to a driver. The driver sees it in the app. It does not change their status. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin(req);
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const body = (await req.json().catch(() => ({}))) as { message?: unknown };
  const message = typeof body.message === "string" ? body.message.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 300) : "";
  if (message.length < 3) return NextResponse.json({ error: "MESSAGE_REQUIRED" }, { status: 400 });
  const d = Number.isInteger(id) && id > 0 ? await getDriverFull(id) : null;
  if (!d || !inScope(a, d.district)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  await addNote(id, message, a.mobile);
  await logAdminAction(a.mobile, "driver_note", String(id), { message });
  return NextResponse.json({ ok: true });
}
