import SharedTrip from "@/components/SharedTrip";

export default async function Page({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ k?: string }> }) {
  const { ref } = await params;
  const { k } = await searchParams;
  return <SharedTrip refId={ref} k={k ?? ""} />;
}
