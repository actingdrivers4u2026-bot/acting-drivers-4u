import { logAdminAction, requireAdmin } from "@/lib/admin";
import { getDriverFull } from "@/lib/adminDb";
import { inScope } from "@/lib/adminScope";
import { downloadDoc } from "@/lib/db";

const COLUMN = { photo: "photo_path", licence: "licence_photo_path", aadhaar: "aadhaar_photo_path" } as const;

// Streams a driver document to an admin who is allowed to see documents. Every view is logged.
export async function GET(req: Request, ctx: { params: Promise<{ id: string; kind: string }> }) {
  const a = await requireAdmin(req, { docs: true });
  if ("res" in a) return a.res;
  const { id, kind } = await ctx.params;
  const none = () => new Response(null, { status: 404 });
  if (!(kind in COLUMN)) return none();
  const n = Number(id);
  const d = Number.isInteger(n) && n > 0 ? await getDriverFull(n) : null;
  if (!d || !inScope(a, d.district)) return none();
  const path = d[COLUMN[kind as keyof typeof COLUMN]] as string | null;
  const file = path ? await downloadDoc(path) : null;
  if (!file) return none();
  await logAdminAction(a.mobile, "view_doc", String(n), { kind });
  return new Response(file.body, {
    headers: { "Content-Type": file.headers.get("content-type") ?? "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
