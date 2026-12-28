"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Row } from "../ui";
import { AdminGuard, call, fmtMs } from "./common";
import { PageLoader } from "@/components/Loader";

interface Live {
  ref: string; kind: string; district: string | null; name: string; mobile: string; pickup: string; drop_location: string;
  elapsedMs: number; drivers: { name: string; mobile: string } | null;
}
interface Data {
  stats: {
    people: Record<"customers" | "drivers" | "notSubmitted", number>;
    bookings: Record<"new" | "assigned" | "ongoing" | "completed" | "cancelled" | "today", number>;
    drivers: Record<"pending" | "approved" | "suspended" | "needs_update" | "rejected" | "hold", number>;
    last30: { trips: number; billed: number };
  };
  live: Live[];
  waiting: { ref: string; district: string | null; start_date: string; start_time: string; name: string; pickup: string }[];
  serverNow: number;
}

function Tile({ n, label, href, warn }: { n: number | string; label: string; href?: string; warn?: boolean }) {
  const inner = (
    <div className="card" style={{ margin: 0, textAlign: "center", padding: 12, borderColor: warn ? "#c0392b" : undefined }}>
      <p className="big" style={{ margin: 0 }}>{n}</p>
      <p className="hint" style={{ margin: 0 }}>{label}</p>
    </div>
  );
  return href ? <Link href={href} style={{ textDecoration: "none", color: "inherit" }}>{inner}</Link> : inner;
}

function View() {
  const [d, setD] = useState<Data | null>(null);
  const [tick, setTick] = useState(0);
  const load = useCallback(async () => {
    const r = await call<Data>("/api/admin/stats");
    if (r.ok) { setD(r.data); setTick(0); }
  }, []);
  useEffect(() => {
    load();
    const poll = () => { if (!document.hidden) load(); };
    const a = setInterval(poll, 30000);
    const b = setInterval(() => { if (!document.hidden) setTick((x) => x + 1); }, 1000);
    document.addEventListener("visibilitychange", poll);
    return () => { clearInterval(a); clearInterval(b); document.removeEventListener("visibilitychange", poll); };
  }, [load]);

  if (!d) return <PageLoader />;
  const { stats: s } = d;
  const grid = { display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginBottom: 12 } as const;

  return (
    <>
      <div style={grid}>
        <Tile n={s.bookings.today} label="Trips today" href="/admin/bookings" />
        <Tile n={s.bookings.ongoing} label="Running now" href="/admin/bookings?status=ongoing" />
        <Tile n={s.bookings.new} label="Need a driver" href="/admin/bookings?status=new" warn={s.bookings.new > 0} />
        <Tile n={s.bookings.assigned} label="Assigned, not started" href="/admin/bookings?status=assigned" />
        <Tile n={s.people.customers} label="Customers" />
        <Tile n={s.people.drivers} label="Drivers" href="/admin/drivers" />
        <Tile n={s.drivers.approved} label="Active drivers" href="/admin/drivers" />
        <Tile n={s.people.notSubmitted} label="Not registered yet" href="/admin/drivers?status=not_registered" warn={s.people.notSubmitted > 0} />
        <Tile n={s.drivers.pending} label="Drivers to verify" href="/admin/drivers" warn={s.drivers.pending > 0} />
        <Tile n={s.drivers.hold} label="On hold" href="/admin/drivers" />
      </div>

      <div className="card">
        <h2>Trips running now ({d.live.length})</h2>
        {d.live.length === 0 && <p className="hint">No trip is running right now.</p>}
        {d.live.map((t) => (
          <div key={t.ref} style={{ marginBottom: 14 }}>
            <Row label={`${t.ref} · Running`} value={fmtMs(t.elapsedMs + tick * 1000)} />
            <Row label={t.drivers?.name ?? "-"} value={t.drivers?.mobile ?? ""} />
            <Row label={t.name} value={t.mobile} />
            <p className="hint" style={{ margin: "0 0 6px" }}>{t.pickup} → {t.drop_location}</p>
            <Link className="btn alt" href={`/admin/booking/${t.ref}`}>Open</Link>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Waiting for a driver ({s.bookings.new})</h2>
        {d.waiting.length === 0 && <p className="hint">Nothing waiting.</p>}
        {d.waiting.map((b) => (
          <Link key={b.ref} href={`/admin/booking/${b.ref}`} style={{ textDecoration: "none", color: "inherit" }}>
            <Row label={`${b.ref} · ${b.start_date} ${b.start_time.slice(0, 5)}`} value={b.district ?? "-"} />
          </Link>
        ))}
      </div>

      <div className="card">
        <h2>Statistics</h2>
        <Row label="Assigned, not started" value={String(s.bookings.assigned)} />
        <Row label="Completed (all time)" value={String(s.bookings.completed)} />
        <Row label="Cancelled (all time)" value={String(s.bookings.cancelled)} />
        <Row label="Last 30 days: trips" value={String(s.last30.trips)} />
        <Row label="Last 30 days: billed" value={"₹" + s.last30.billed.toLocaleString("en-IN")} />
        <Row label="Drivers: active" value={String(s.drivers.approved)} />
        <Row label="Drivers: to verify" value={String(s.drivers.pending)} />
        <Row label="Drivers: on hold" value={String(s.drivers.hold)} />
        <Row label="Drivers: asked to update" value={String(s.drivers.needs_update)} />
        <Row label="Drivers: suspended" value={String(s.drivers.suspended)} />
        <Row label="Drivers: rejected" value={String(s.drivers.rejected)} />
      </div>
    </>
  );
}

export default function AdminDashboard() {
  return <AdminGuard>{() => <View />}</AdminGuard>;
}
