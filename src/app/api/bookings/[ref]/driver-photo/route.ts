import { getBookingByRef, downloadDoc } from "@/lib/db";
import { canAccess } from "@/lib/access";
import { getSession } from "@/lib/session";

// Streams the assigned driver's photo to the customer who owns the booking. The file bucket stays private.
export async function GET(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  const token = new URL(req.url).searchParams.get("t") ?? "";
  const none = () => new Response(null, { status: 404 });
  if (!/^AD[A-Z0-9]{6}$/.test(ref)) return none();
  const b = await getBookingByRef(ref);
  if (!b || !(await canAccess(b, token, await getSession(req)))) return none();
  if (!["assigned", "ongoing", "completed"].includes(b.status) || !b.drivers?.photo_path) return none();
  // A small picture is enough here. Older drivers without one fall back to the full photo.
  const file = await downloadDoc(b.drivers.thumb_path ?? b.drivers.photo_path);
  if (!file) return none();
  return new Response(file.body, {
    headers: {
      "Content-Type": file.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
