import { NextResponse } from "next/server";
import { adminMobiles, notify } from "@/lib/notify";
import { getDistricts, getPricing } from "@/lib/config";
import { MAX_IMAGE_BYTES, parseDriver, sniffImage } from "@/lib/driver";
import { dbEnabled, deleteDocs, insertDriver, licenceUsed, uploadDoc } from "@/lib/db";
import { allow } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { todayLocal } from "@/lib/time";

const FILES = ["photo", "licence"] as const;

/** Optional 256 px picture made by the app. If it is missing or not a real image, the full photo is used instead. */
async function readThumb(form: FormData): Promise<{ bytes: Uint8Array; mime: string; ext: string } | null> {
  const f = form.get("thumb");
  if (!(f instanceof File) || f.size === 0 || f.size > 150_000) return null;
  const bytes = new Uint8Array(await f.arrayBuffer());
  const t = sniffImage(bytes);
  return t ? { bytes, ...t } : null;
}


export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "NO_DB" }, { status: 503 });
  if (!allow("driverreg:" + s.mobile, 3, 3_600_000)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "INVALID_FORM" }, { status: 400 });
  }
  const str = (k: string) => form.get(k);
  const cfg = await getPricing();
  const parsed = parseDriver(
    {
      name: str("name"), dob: str("dob"), gender: str("gender"), address: str("address"), district: str("district"), city: str("city"),
      pincode: str("pincode"), licenceNo: str("licenceNo"), licenceExpiry: str("licenceExpiry"),
      aadhaarLast4: str("aadhaarLast4"), experienceYears: str("experienceYears"),
      hillExperienced: str("hillExperienced") === "true", languages: form.getAll("languages"),
      gears: form.getAll("gears"), emergencyMobile: str("emergencyMobile"), consent: str("consent") === "true",
    },
    todayLocal(cfg),
    s.mobile,
    await getDistricts(),
  );
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  // One licence, one driver account: a second mobile number cannot register the same licence.
  if (await licenceUsed(parsed.value.licenceNo)) return NextResponse.json({ error: "LICENCE_USED" }, { status: 409 });

  // Check every image (size, and the real type from its bytes) before anything is stored.
  const imgs: Record<string, { bytes: Uint8Array; mime: string; ext: string }> = {};
  for (const k of FILES) {
    const f = form.get(k);
    if (!(f instanceof File) || f.size === 0 || f.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "INVALID_FILE", field: k }, { status: 400 });
    }
    const bytes = new Uint8Array(await f.arrayBuffer());
    const t = sniffImage(bytes);
    if (!t) return NextResponse.json({ error: "INVALID_FILE", field: k }, { status: 400 });
    imgs[k] = { bytes, ...t };
  }

  const id = crypto.randomUUID();
  const paths = FILES.map((k) => `${id}/${k}.${imgs[k].ext}`);
  const thumb = await readThumb(form);
  const thumbPath = thumb ? `${id}/thumb.${thumb.ext}` : null;
  if (thumbPath) paths.push(thumbPath); // so it is cleaned up together with the rest if something fails
  try {
    await Promise.all(FILES.map((k, i) => uploadDoc(paths[i], imgs[k].bytes, imgs[k].mime)));
    if (thumb && thumbPath) await uploadDoc(thumbPath, thumb.bytes, thumb.mime);
    const v = parsed.value;
    const r = await insertDriver({
      name: v.name, mobile: s.mobile, is_woman: v.gender === "Woman", hill_experienced: v.hillExperienced,
      dob: v.dob, gender: v.gender, address: v.address, district: v.district, city: v.city, pincode: v.pincode,
      licence_no: v.licenceNo, licence_expiry: v.licenceExpiry, aadhaar_last4: v.aadhaarLast4,
      experience_years: v.experienceYears, languages: v.languages, gears: v.gears, emergency_mobile: v.emergencyMobile,
      photo_path: paths[0], licence_photo_path: paths[1], thumb_path: thumbPath, consent_at: new Date().toISOString(),
    });
    if (r !== "created") {
      await deleteDocs(paths);
      return NextResponse.json({ error: r === "licence" ? "LICENCE_USED" : "ALREADY_REGISTERED" }, { status: 409 });
    }
  } catch (e) {
    console.error("driver register failed", e);
    await deleteDocs(paths);
    return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
  }
  notify((await adminMobiles(parsed.value.district)).map((m) => ({ mobile: m, kind: "driver_review" as const, lang: "en" as const, input: { driverName: parsed.value.name }, url: "/admin/drivers" })));
  return NextResponse.json({ ok: true, status: "pending" });
}
