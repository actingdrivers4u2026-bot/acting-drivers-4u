import LoginForm from "@/components/LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; role?: string }> }) {
  const { next, role } = await searchParams;
  // Only same-site paths are allowed, so the link cannot send people to another website.
  const safe = next && /^\/[A-Za-z0-9/_-]*$/.test(next) && !next.startsWith("//") ? next : "/";
  return <LoginForm next={safe} asDriver={role === "driver"} />;
}
