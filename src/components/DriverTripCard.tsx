"use client";

import Route from "./Route";
import Link from "next/link";
import { kindKey, toKey } from "@/lib/render";
import { useApp } from "./AppProvider";
import { Row } from "./ui";

export interface DriverTripSummary {
  ref: string;
  status: string;
  kind: "Hourly" | "Day" | "Hill";
  start_date: string;
  start_time: string;
  end_date?: string | null;
  trip_type?: string;
  pickup: string;
  drop_location: string;
  total: number;
  final_total: number | null;
  name: string;
  /** assigned trips only: the earliest moment Start is allowed */
  canStartAt?: string;
}

/** "30 Dec 2026, 8:00 am" on this phone's clock. */
export function phoneDateTime(tr: { date: (d: string) => string; time: (t: string) => string }, iso: string) {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${tr.date(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`)}, ${tr.time(`${two(d.getHours())}:${two(d.getMinutes())}`)}`;
}
const STATUS: Record<string, string> = { assigned: "statusAssigned", ongoing: "statusOngoing", completed: "statusCompleted", cancelled: "statusCancelled" };

/** Commission on a finished trip. */
export interface TripFee { commission: number; paid: number; remaining: number }

export default function DriverTripCard({ b, fee }: { b: DriverTripSummary; fee?: TripFee }) {
  const { tr } = useApp();
  const { t } = tr;
  const early = !!b.canStartAt && Date.now() < Date.parse(b.canStartAt);
  return (
    <div className="card">
      {b.status === "ongoing" && <span className="livetag">LIVE</span>}
      <div className="headrow bkhead">
        <h2>{b.ref} · {t(kindKey(b.kind))}</h2>
        <span className={b.status === "cancelled" ? "badge no" : "badge"}>{t(STATUS[b.status] ?? "statusNew")}</span>
      </div>
      <Route from={b.pickup} to={b.drop_location} fromLabel={t("pickup")} toLabel={t(toKey(b.trip_type))} />
      <div className="bkfoot">
        <div>
          <b>{tr.date(b.start_date)}{b.end_date && b.end_date !== b.start_date ? " - " + tr.date(b.end_date) : ""}</b>
          <small>{tr.time(b.start_time.slice(0, 5))}</small>
        </div>
        <div className="bkamt">
          {b.final_total == null && <small>{t("approx")}</small>}
          <strong>{tr.money(b.final_total ?? b.total)}</strong>
        </div>
      </div>
      {fee && (
        <div className="ctrip">
          <header>
            <b>{t("cmFee")} {tr.money(fee.commission)}</b>
            <span className={!fee.remaining ? "badge" : fee.paid ? "badge part" : "badge no"}>{t(!fee.remaining ? "cmStPaid" : fee.paid ? "cmStPart" : "cmStDue")}</span>
          </header>
          {fee.remaining > 0 && <Row label={t("cmLeft")} value={tr.money(fee.remaining)} />}
        </div>
      )}
      {early && (
        <>
          <p className="hint">{t("tripTooEarly", { time: phoneDateTime(tr, b.canStartAt!) })}</p>
          <button className="btn" type="button" disabled>{t("tripStart")}</button>
        </>
      )}
      <Link className="btn alt" href={`/driver/trip/${b.ref}`}>
        {early ? t("bkTitle") : b.status === "assigned" ? t("tripStart") : b.status === "ongoing" ? t("tripRunning") : t("bkTitle")}
      </Link>
    </div>
  );
}
