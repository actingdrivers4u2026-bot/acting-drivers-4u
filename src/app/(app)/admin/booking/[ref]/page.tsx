import AdminBooking from "@/components/admin/Booking";
export default async function Page({ params }: { params: Promise<{ ref: string }> }) { return <AdminBooking refId={(await params).ref} />; }
