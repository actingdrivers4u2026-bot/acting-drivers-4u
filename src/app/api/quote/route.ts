import { NextResponse } from "next/server";
import { getPricing } from "@/lib/config";
import { quote, validateQuoteInput, type QuoteInput } from "@/lib/pricing/engine";

export async function POST(req: Request) {
  const cfg = await getPricing();
  let body: QuoteInput;
  try {
    body = (await req.json()) as QuoteInput;
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  if (!["Hourly", "Day", "Hill"].includes(body.kind) || !["Round", "Single"].includes(body.trip)) {
    return NextResponse.json({ error: "INVALID_KIND" }, { status: 400 });
  }
  const bad = validateQuoteInput(cfg, body);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  const q = quote(cfg, body);
  if (!q) return NextResponse.json({ error: "INCOMPLETE" }, { status: 400 });
  return NextResponse.json(q);
}
