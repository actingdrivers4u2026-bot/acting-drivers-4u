import AdminDriver from "@/components/admin/Driver";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <AdminDriver id={(await params).id} />; }
