import { NextResponse } from "next/server";
import { getDicts } from "@/lib/config";

// The texts of one switched-on language. Public, the same for everyone, so browsers and the CDN may keep it for a few minutes.
export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  if (!/^[a-z]{2,3}$/.test(code)) return new NextResponse(null, { status: 404 });
  const dict = (await getDicts())[code];
  if (!dict) return new NextResponse(null, { status: 404 });
  return NextResponse.json(dict, { headers: { "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600" } });
}
