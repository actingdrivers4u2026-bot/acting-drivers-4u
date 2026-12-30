import BookForm from "@/components/BookForm";
import type { PackageKind } from "@/lib/pricing/engine";

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; pref?: string }>;
}) {
  const sp = await searchParams;
  const kind: PackageKind = sp.kind === "Day" || sp.kind === "Hill" ? sp.kind : "Hourly";
  return <BookForm initialKind={kind} initialPref={sp.pref === "Woman" ? "Woman" : "Any"} fromTile={!!sp.kind} />;
}
