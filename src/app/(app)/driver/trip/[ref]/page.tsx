import DriverTrip from "@/components/DriverTrip";

export default async function Page({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  return <DriverTrip refId={ref} />;
}
