import { NextResponse } from "next/server";
import { otpMode, sendOtp } from "@/lib/otp";
import { allow } from "@/lib/rateLimit";

export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  let body: { mobile?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const mobile = typeof body.mobile === "string" ? body.mobile : "";
  if (!/^[6-9]\d{9}$/.test(mobile)) return NextResponse.json({ error: "INVALID_MOBILE" }, { status: 400 });

  // Each SMS costs money, so limit per number and per IP.
  if (!allow("otp-m:" + mobile, 1, 60_000) || !allow("otp-m-h:" + mobile, 5, 3_600_000) || !allow("otp-ip:" + ip, 20, 3_600_000)) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }
  const r = await sendOtp(mobile);
  if (r !== "sent") return NextResponse.json({ error: r }, { status: r === "NOT_CONFIGURED" ? 503 : 502 });
  return NextResponse.json({ ok: true, testMode: otpMode() === "fixed" });
}
