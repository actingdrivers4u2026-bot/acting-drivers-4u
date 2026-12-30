import { NextResponse } from "next/server";
import { adminMobiles, notify } from "@/lib/notify";
import { getDistricts, getPricing } from "@/lib/config";
import { MAX_IMAGE_BYTES, parseDriver, sniffImage } from "@/lib/driver";
import { dbEnabled, deleteDocs, getDriverSelf, licenceUsed, patchDriverIf, uploadDoc } from "@/lib/db";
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


/** A driver corrects their details after admin feedback. Photos are optional: only new ones replace the old. */
export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "NO_DB" }, { status: 503 });
  if (!allow("driverupd:" + s.mobile, 3, 3_600_000)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });

  const me = await getDriverSelf(s.mobile);
  if (!me) return NextResponse.json({ error: "NOT_REGISTERED" }, { status: 404 });
  if (!["needs_update", "pending", "rejected"].includes(me.status)) return NextResponse.json({ error: "NOT_EDITABLE" }, { status: 409 });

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

  if (await licenceUsed(parsed.value.licenceNo, me.id)) return NextResponse.json({ error: "LICENCE_USED" }, { status: 409 });

  const imgs: Record<string, { bytes: Uint8Array; mime: string; ext: string }> = {};
  for (const k of FILES) {
    const f = form.get(k);
    if (!(f instanceof File) || f.size === 0) continue; // keep the old one
    if (f.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: "INVALID_FILE", field: k }, { status: 400 });
    const bytes = new Uint8Array(await f.arrayBuffer());
    const t = sniffImage(bytes);
    if (!t) return NextResponse.json({ error: "INVALID_FILE", field: k }, { status: 400 });
    imgs[k] = { bytes, ...t };
  }

  const id = crypto.randomUUID();
  const newPaths: Record<string, string> = {};
  const old = { photo: me.photo_path, licence: me.licence_photo_path };
  try {
    for (const k of FILES) {
      if (!imgs[k]) continue;
      newPaths[k] = `${id}/${k}.${imgs[k].ext}`;
      await uploadDoc(newPaths[k], imgs[k].bytes, imgs[k].mime);
    }
    const v = parsed.value;
    const thumb = imgs.photo ? await readThumb(form) : null;
    if (thumb) {
      newPaths.thumb = `${id}/thumb.${thumb.ext}`;
      await uploadDoc(newPaths.thumb, thumb.bytes, thumb.mime);
    }
    const ok = await patchDriverIf(me.id, ["needs_update", "pending", "rejected"], {
      is_woman: v.gender === "Woman", hill_experienced: v.hillExperienced, dob: v.dob, gender: v.gender, address: v.address, district: v.district,
      city: v.city, pincode: v.pincode, licence_no: v.licenceNo, licence_expiry: v.licenceExpiry, aadhaar_last4: v.aadhaarLast4,
      experience_years: v.experienceYears, languages: v.languages, gears: v.gears, emergency_mobile: v.emergencyMobile,
      ...(newPaths.photo ? { photo_path: newPaths.photo, thumb_path: newPaths.thumb ?? null } : {}), ...(newPaths.licence ? { licence_photo_path: newPaths.licence } : {}),
      status: "pending", rejected_reason: null,
    });
    if (!ok) {
      await deleteDocs(Object.values(newPaths));
      return NextResponse.json({ error: "NOT_EDITABLE" }, { status: 409 });
    }
    await deleteDocs([...FILES.filter((k) => newPaths[k]).map((k) => old[k]).filter((p): p is string => !!p), ...(newPaths.photo && me.thumb_path ? [me.thumb_path] : [])]);
  } catch (e) {
    console.error("driver update failed", e);
    await deleteDocs(Object.values(newPaths));
    return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
  }
  notify((await adminMobiles(parsed.value.district)).map((m) => ({ mobile: m, kind: "driver_review" as const, lang: "en" as const, input: { driverName: parsed.value.name }, url: "/admin/drivers" })));
  return NextResponse.json({ ok: true, status: "pending" });
}
