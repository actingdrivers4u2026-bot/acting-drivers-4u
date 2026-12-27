import BookingView from "@/components/BookingView";

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { ref } = await params;
  const { t } = await searchParams;
  return <BookingView refId={ref} token={t ?? ""} />;
}
