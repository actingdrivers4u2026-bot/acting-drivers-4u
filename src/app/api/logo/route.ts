import { freshSetting } from "@/lib/adminDb";

// The logo the admin uploaded. Public, because the login page shows it. The address carries ?v=<version>, so each new upload gets a new address and can be cached for long.
export async function GET(req: Request) {
  const l = await freshSetting<{ mime: string; b64: string } | null>("logo").catch(() => null);
  if (!l || !l.b64) return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
  const versioned = new URL(req.url).searchParams.has("v");
  return new Response(Buffer.from(l.b64, "base64"), {
    headers: {
      "Content-Type": l.mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=60",
    },
  });
}
