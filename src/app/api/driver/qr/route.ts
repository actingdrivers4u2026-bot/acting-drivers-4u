import { NextResponse } from "next/server";
import { deleteDocs, downloadDoc, uploadDoc } from "@/lib/db";
import { MAX_IMAGE_BYTES, sniffImage } from "@/lib/driver";
import { requireDriver } from "@/lib/driverAuth";
import { allow } from "@/lib/rateLimit";

// The approved driver's own payment QR picture. One per driver, at a fixed place in private storage,
// and only the driver can read it: they show it to the customer on their own phone.
const pathFor = (id: number) => `qr/${id}.jpg`;

export async function GET(req: Request) {
  const d = await requireDriver(req);
  if ("res" in d) return d.res;
  const file = await downloadDoc(pathFor(d.driver.id));
  if (!file) return new Response(null, { status: 404 });
  return new Response(file.body, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function POST(req: Request) {
  const d = await requireDriver(req);
  if ("res" in d) return d.res;
  if (!allow("driverqr:" + d.mobile, 5, 3_600_000)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const f = (await req.formData().catch(() => null))?.get("qr");
  if (!(f instanceof File) || f.size === 0 || f.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: "INVALID_FILE" }, { status: 400 });
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (sniffImage(bytes)?.ext !== "jpg") return NextResponse.json({ error: "INVALID_FILE" }, { status: 400 });
  try {
    await deleteDocs([pathFor(d.driver.id)]);
    await uploadDoc(pathFor(d.driver.id), bytes, "image/jpeg");
  } catch (e) {
    console.error("driver qr upload failed", e);
    return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
