import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";

export async function GET(req: Request) {
  const a = await requireAdmin(req);
  if ("res" in a) return a.res;
  return NextResponse.json({ mobile: a.mobile, name: a.name, role: a.role, districts: a.districts, canViewDocs: a.canViewDocs });
}
