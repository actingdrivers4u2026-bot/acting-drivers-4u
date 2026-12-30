import { NextResponse } from "next/server";
import { dbEnabled } from "@/lib/db";
import { userPin } from "@/lib/pinDb";
import { getSession } from "@/lib/session";

export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ pin: null });
  return NextResponse.json({ pin: await userPin(s.mobile) }, { headers: { "Cache-Control": "no-store" } });
}
