import { NextResponse } from "next/server";
import { listNotes } from "@/lib/adminDb";
import { dbEnabled, getDriverSelf } from "@/lib/db";
import { getSession } from "@/lib/session";

export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "NO_DB" }, { status: 503 });
  const d = await getDriverSelf(s.mobile);
  if (!d) return NextResponse.json({ registered: false }, { headers: { "Cache-Control": "no-store" } });
  // Admin feedback, newest first. The driver's own details come back so the update form can be filled in.
  const notes = (await listNotes(d.id, 5)).map((n) => ({ message: n.message, at: n.created_at }));
  const { photo_path, licence_photo_path, aadhaar_photo_path, thumb_path, id, ...profile } = d;
  return NextResponse.json(
    { registered: true, status: d.status, reason: d.status === "rejected" ? d.rejected_reason : null, notes, profile },
    { headers: { "Cache-Control": "no-store" } },
  );
}
