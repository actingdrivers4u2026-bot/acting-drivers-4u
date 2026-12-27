import { NextResponse } from "next/server";
import { deleteDocs, downloadDoc, getDriverSelf, patchDriverIf, uploadDoc } from "@/lib/db";
import { MAX_IMAGE_BYTES, SELF_EDIT_STATUSES, sniffImage } from "@/lib/driver";
import { requireEditableDriver } from "@/lib/driverAuth";
import { allow } from "@/lib/rateLimit";

/** The driver's own photo. */
export async function GET(req: Request) {
  const d = await requireEditableDriver(req);
  if ("res" in d) return d.res;
  const me = await getDriverSelf(d.mobile);
  const file = me?.photo_path ? await downloadDoc(me.photo_path) : null;
  if (!file) return new Response(null, { status: 404 });
  return new Response(file.body, {
    headers: { "Content-Type": file.headers.get("content-type") ?? "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}

/** Replaces the photo customers see. The driver's status does not change. */
export async function POST(req: Request) {
  const d = await requireEditableDriver(req);
  if ("res" in d) return d.res;
  if (!allow("driverphoto:" + d.mobile, 5, 3_600_000)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const read = async (key: string, max: number) => {
    const f = form?.get(key);
    if (!(f instanceof File) || f.size === 0 || f.size > max) return null;
    const bytes = new Uint8Array(await f.arrayBuffer());
    const t = sniffImage(bytes);
    return t ? { bytes, ...t } : null;
  };
  const photo = await read("photo", MAX_IMAGE_BYTES);
  if (!photo) return NextResponse.json({ error: "INVALID_FILE" }, { status: 400 });
  const thumb = await read("thumb", 150_000);
  const me = await getDriverSelf(d.mobile);
  if (!me) return NextResponse.json({ error: "NOT_REGISTERED" }, { status: 404 });

  const id = crypto.randomUUID();
  const photoPath = `${id}/photo.${photo.ext}`;
  const thumbPath = thumb ? `${id}/thumb.${thumb.ext}` : null;
  const added = thumbPath ? [photoPath, thumbPath] : [photoPath];
  try {
    await uploadDoc(photoPath, photo.bytes, photo.mime);
    if (thumb && thumbPath) await uploadDoc(thumbPath, thumb.bytes, thumb.mime);
    if (!(await patchDriverIf(d.id, SELF_EDIT_STATUSES, { photo_path: photoPath, thumb_path: thumbPath }))) throw new Error("not editable");
  } catch (e) {
    console.error("driver photo update failed", e);
    await deleteDocs(added);
    return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
  }
  await deleteDocs([me.photo_path, me.thumb_path].filter((p): p is string => !!p));
  return NextResponse.json({ ok: true });
}
