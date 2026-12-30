"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useApp } from "../AppProvider";
import { PageLoader, SaveOverlay, trackSave } from "@/components/Loader";

export interface Me {
  mobile: string;
  name: string;
  role: "super" | "admin" | "area";
  districts: string[];
  canViewDocs: boolean;
}

/** `ownLoader`: the page shows its own loader, so the shared "saving" one is left out. */
export async function call<T = any>(url: string, body?: unknown, ownLoader = false): Promise<{ ok: boolean; status: number; data: T }> {
  const send = () =>
    fetch(url, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const res = await (body === undefined || ownLoader ? send() : trackSave(send));
  return { ok: res.ok, status: res.status, data: (await res.json().catch(() => ({}))) as T };
}

const DENIED: Record<string, string> = {
  NOT_ADMIN: "This account is not an admin.",
  SUPER_ONLY: "Only a super admin can open this page.",
  ADMIN_NEEDS_REAL_OTP: "Admin access is switched off while the test OTP is on. Use real SMS OTP, or set ADMIN_ALLOW_FIXED_OTP=true for testing only.",
  NO_DB: "The database is not connected.",
};

/** Checks the admin once, then shows the page. `superOnly` pages refuse area admins. */
export function AdminGuard({ superOnly, children }: { superOnly?: boolean; children: (me: Me) => ReactNode }) {
  const { user } = useApp();
  const path = usePathname();
  const [st, setSt] = useState<{ s: "loading" } | { s: "ok"; me: Me } | { s: "no"; msg: string }>({ s: "loading" });

  useEffect(() => {
    if (!user) return;
    call<Me & { error?: string }>("/api/admin/me").then((r) => {
      if (r.ok) setSt({ s: "ok", me: r.data });
      else setSt({ s: "no", msg: DENIED[r.data.error ?? ""] ?? "Could not open the admin area." });
    });
  }, [user]);

  if (user === undefined) return <PageLoader />;
  if (user === null) return <div className="wrap"><div className="card"><Link className="btn" href={`/login?next=${path}`}>Log in</Link></div></div>;
  if (st.s === "loading") return <PageLoader />;
  if (st.s === "no") return <div className="wrap"><div className="card"><p className="hint err">{st.msg}</p></div></div>;
  if (superOnly && st.me.role !== "super") return <div className="wrap"><div className="card"><p className="hint err">{DENIED.SUPER_ONLY}</p></div></div>;
  return (
    <div className="wrap wide">
      <SaveOverlay />
      <Nav me={st.me} />
      {children(st.me)}
    </div>
  );
}

function Nav({ me }: { me: Me }) {
  const path = usePathname();
  const router = useRouter();
  const { logout } = useApp();
  const leave = async () => {
    await logout();
    router.replace("/login");
  };
  const items: [string, string, string][] = [["/admin", "📊", "Home"], ["/admin/bookings", "📋", "Bookings"], ["/admin/drivers", "🧑‍✈️", "Drivers"]];
  if (me.role === "super") items.push(["/admin/leads", "📞", "Follow up"], ["/admin/settings", "⚙️", "Settings"], ["/admin/admins", "🛡️", "Admins"]);
  const on = (h: string) =>
    h === "/admin" ? path === "/admin" : path.startsWith(h === "/admin/bookings" ? "/admin/booking" : h === "/admin/drivers" ? "/admin/driver" : h);
  return (
    <>
      <div className="adminwho">
        <p>
          <b>{me.name}</b>
          <span>{me.role === "super" ? "Super admin" : me.role === "area" ? "Area admin: " + me.districts.join(", ") : "Admin"}</span>
        </p>
        <button type="button" onClick={leave}>Logout</button>
      </div>
      <nav className="adminnav">
        {items.map(([h, icon, l]) => (
          <Link key={h} href={h} aria-current={on(h) ? "page" : undefined}>
            <i aria-hidden="true">{icon}</i>
            {l}
          </Link>
        ))}
      </nav>
    </>
  );
}

export const STATUS_LABEL: Record<string, string> = {
  new: "New", assigned: "Assigned", ongoing: "In progress", completed: "Completed", cancelled: "Cancelled",
  needs_update: "Needs update", pending: "Pending", approved: "Approved", rejected: "Rejected", suspended: "Suspended", hold: "On hold",
};

export const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export const fmtMs = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60000));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};

/** Red: a new booking still needs a driver. Green: a driver is assigned. */
export function BookingDot({ status }: { status: string }) {
  if (status !== "new" && status !== "assigned") return null;
  return <span className={status === "new" ? "dot" : "dot free"} aria-hidden="true" />;
}
