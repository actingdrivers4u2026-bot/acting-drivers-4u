"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Summary } from "@/lib/rating";
import type { driverStats } from "@/lib/driverStats";
import BackToCustomer from "./BackToCustomer";
import { useApp } from "./AppProvider";
import { Row, Verified } from "./ui";
import DriverTripCard, { type DriverTripSummary } from "./DriverTripCard";
import { PageLoader } from "@/components/Loader";

interface Data {
  driver: { name: string };
  trips: DriverTripSummary[];
  tripsCompleted: number;
  commission: { due: number; trips: number; blocked: boolean; maxTrips: number; freeLeft: number };
  summary: Summary;
  stats: ReturnType<typeof driverStats>;
  comments: { text: string; overall: number; at: string }[];
}

export default function DriverDashboard() {
  const { tr, user, cfg } = useApp();
  const { t } = tr;
  const [d, setD] = useState<Data | null>(null);
  const [notes, setNotes] = useState<{ message: string }[]>([]);
  const [err, setErr] = useState<"" | "login" | "notdriver" | "error">("");

  useEffect(() => {
    if (!user) return;
    // A rejection reason is shown together with the admin's messages.
    fetch("/api/driver/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => setNotes([...(m?.reason ? [{ message: m.reason as string }] : []), ...(m?.notes ?? [])]))
      .catch(() => undefined);
    if (user.driverStatus && user.driverStatus !== "approved") return;
    fetch("/api/driver/bookings", { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 403) return setErr("notdriver");
        if (!r.ok) return setErr("error");
        setD(await r.json());
      })
      .catch(() => setErr("error"));
  }, [user]);

  if (user === undefined) return <PageLoader />;
  if (user === null) {
    return <div className="wrap"><div className="card"><Link className="btn" href="/login?next=/driver">{t("loginBtn")}</Link></div></div>;
  }
  // Until approval the dashboard says where the application stands and what to do next.
  const status = user.driverStatus;
  if (status && status !== "approved") {
    const incomplete = status === "incomplete";
    const message = { incomplete: "drvFinish", pending: "dPending", needs_update: "dNeedsUpdate", rejected: "dRejected", hold: "dHold", suspended: "dSuspended" }[status] ?? "dPending";
    const next = incomplete
      ? (["/driver/register", "drvTodoGo"] as const)
      : status === "pending" || status === "needs_update" || status === "rejected"
        ? (["/driver/register", "dUpdateBtn"] as const)
        : status === "hold" ? (["/profile", "tabProfile"] as const) : null;
    return (
      <div className="wrap">
        <div className="card">
          <h2>{t(incomplete ? "drvTodoTitle" : "drvRegTitle")}</h2>
          <p><b>{t(message)}</b></p>
          {incomplete &&
            ([["👤", "drvTodo1"], ["🪪", "drvTodo2"], ["📷", "drvTodo3"]] as const).map(([icon, key]) => (
              <Row key={key} label={`${icon} ${t(key)}`} value={t("drvTodoPending")} />
            ))}
          {notes.length > 0 && (
            <>
              <h2>{t("dFeedback")}</h2>
              {notes.map((n, i) => <p key={i} className="hint" style={{ margin: "4px 0" }}>{n.message}</p>)}
            </>
          )}
          {next && <Link className="btn" href={next[0]}>{t(next[1])}</Link>}
          {incomplete && <BackToCustomer />}
          <a className="btn alt" href={`tel:+${cfg.business.phone}`}>{t("callUs")}</a>
        </div>
      </div>
    );
  }
  if (err === "notdriver") {
    return (
      <div className="wrap">
        <div className="card">
          <p>{t("drvNotApproved")}</p>
          <Link className="btn alt" href="/driver/register">{t("drvBecome")}</Link>
        </div>
      </div>
    );
  }
  if (err) return <div className="wrap"><p className="hint err">{t("tripErr")}</p></div>;
  if (!d) return <PageLoader />;

  const a = d.summary.avg;
  const aspects: [string, number][] = a
    ? [["rOverall", a.overall], ["rSafety", a.safety], ["rPunctual", a.punctuality], ["rBehave", a.behaviour], ["rCar", a.carCare]]
    : [];
  return (
    <div className="wrap">
      {(d.commission.due > 0 || d.commission.freeLeft > 0) && (
        <div className="card">
          <h2>{t("cmTitle")}</h2>
          {d.commission.freeLeft > 0 && <p className="hint">{t("cmFree", { x: d.commission.freeLeft })}</p>}
          {d.commission.due > 0 && (
            <>
              <p className="big">{tr.money(d.commission.due)}</p>
              <p className={d.commission.blocked ? "hint err" : "hint"}>{t(d.commission.blocked ? "cmBlocked" : "cmDue", { x: d.commission.trips, max: d.commission.maxTrips })}</p>
              <a className="btn alt" href={`tel:+${cfg.business.phone}`}>{t("callUs")}</a>
            </>
          )}
        </div>
      )}
      <div className="card">
        <div className="headrow">
          <h2>{t("stMonth")}</h2>
          <Verified label={t("verified")} />
        </div>
        <p className="hint">{t("drvRankHint")}</p>
        <div className="stats">
          {([["🚗", String(d.stats.month.trips), "stTrips"], ["⏱️", String(d.stats.month.hours), "stHours"], ["💰", tr.money(d.stats.month.billed), "stBilled"], ["📅", String(d.stats.upcoming), "stUpcoming"]] as const).map(([icon, value, label]) => (
            <div key={label}>
              <i aria-hidden="true">{icon}</i>
              <b>{value}</b>
              <small>{t(label)}</small>
            </div>
          ))}
        </div>
        <Row label={t("stAll")} value={`${t("stTripsN", { n: d.stats.all.trips })} · ${t("stHoursN", { n: d.stats.all.hours })} · ${tr.money(d.stats.all.billed)}`} />
        {d.stats.unpaid > 0 && <p className="hint err">{t("stUnpaid", { n: d.stats.unpaid })}</p>}
      </div>

      <div className="card">
        <h2>{t("drvRatings")}</h2>
        {a ? (
          <>
            <p className="big">{a.overall} ★</p>
            <p className="hint">{t("drvRatedN", { n: d.summary.count })} · {t("drvDoneN", { n: d.tripsCompleted })}</p>
            {aspects.slice(1).map(([k, v]) => <Row key={k} label={t(k)} value={`${v} ★`} />)}
          </>
        ) : (
          <p className="hint">{t("drvNoRatings")} · {t("drvDoneN", { n: d.tripsCompleted })}</p>
        )}
      </div>

      {notes.length > 0 && (
        <div className="card">
          <h2>{t("dFeedback")}</h2>
          {notes.map((n, i) => <p key={i} className="hint" style={{ margin: "4px 0" }}>{n.message}</p>)}
        </div>
      )}

      {/* only what still needs doing; the full history is on the trips page */}
      {d.trips.map((b) => <DriverTripCard key={b.ref} b={b} />)}
      {d.trips.length === 0 && <p className="hint">{t("drvNoTrips")}</p>}
      <Link className="btn alt" href="/driver/trips" style={{ marginBottom: 14 }}>{t("drvTrips")}</Link>

      {d.comments.length > 0 && (
        <div className="card">
          <h2>{t("drvComments")}</h2>
          {d.comments.map((c, i) => (
            <p key={i} className="hint" style={{ margin: "0 0 10px" }}>{"★".repeat(c.overall)} {c.text}</p>
          ))}
        </div>
      )}
    </div>
  );
}
