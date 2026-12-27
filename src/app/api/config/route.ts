import { NextResponse } from "next/server";
import { getAppConfig } from "@/lib/config";

export async function GET() {
  return NextResponse.json(await getAppConfig(), {
    headers: { "Cache-Control": "public, max-age=60" },
  });
}
