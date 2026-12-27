import { NextResponse } from "next/server";
import { verifyOtp } from "@/lib/otp";
import { upsertUser } from "@/lib/db";
import { allow } from "@/lib/rateLimit";
import { SESSION_COOKIE, SESSION_DAYS, cookieOptions, createSession } from "@/lib/session";

export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  let body: { mobile?: unknown; code?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const mobile = typeof body.mobile === "string" ? body.mobile : "";
  const code = typeof body.code === "string" ? body.code : "";
  if (!/^[6-9]\d{9}$/.test(mobile)) return NextResponse.json({ error: "INVALID_MOBILE" }, { status: 400 });
  if (!allow("otp-v:" + mobile, 10, 600_000) || !allow("otp-v-ip:" + ip, 30, 600_000)) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }
  if (!(await verifyOtp(mobile, code))) return NextResponse.json({ error: "WRONG_OTP" }, { status: 401 });

  const user = await upsertUser(mobile);
  const res = NextResponse.json({ ok: true, mobile, name: user?.name ?? null });
  res.cookies.set(SESSION_COOKIE, await createSession(mobile, user?.name ?? null), cookieOptions(SESSION_DAYS * 86400));
  return res;
}
