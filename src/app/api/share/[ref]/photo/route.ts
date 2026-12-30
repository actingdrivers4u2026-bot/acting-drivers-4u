import { downloadDoc } from "@/lib/db";
import { sharedBooking, showsDriver } from "@/lib/shared";

export async function GET(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  const none = () => new Response(null, { status: 404 });
  const b = await sharedBooking(req, ref);
  if (!b || !showsDriver(b) || !b.drivers?.photo_path) return none();
  const file = await downloadDoc(b.drivers.thumb_path ?? b.drivers.photo_path);
  if (!file) return none();
  return new Response(file.body, {
    headers: { "Content-Type": file.headers.get("content-type") ?? "image/jpeg", "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
  });
}
