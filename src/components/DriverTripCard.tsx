"use client";

import Link from "next/link";
import { kindKey } from "@/lib/render";
import { useApp } from "./AppProvider";
import { Row } from "./ui";

export interface DriverTripSummary {
  ref: string;
  status: string;
  kind: "Hourly" | "Day" | "Hill";
  start_date: string;
  start_time: string;
  pickup: string;
  drop_location: string;
  total: number;
  final_total: number | null;
  name: string;
}
const STATUS: Record<string, string> = { assigned: "statusAssigned", ongoing: "statusOngoing", completed: "statusCompleted", cancelled: "statusCancelled" };

export default function DriverTripCard({ b }: { b: DriverTripSummary }) {
  const { tr } = useApp();
  const { t } = tr;
  return (
    <div className="card">
      <Row label={`${b.ref} · ${t(kindKey(b.kind))}`} value={t(STATUS[b.status] ?? "statusNew")} />
      <Row label={tr.date(b.start_date) + ", " + tr.time(b.start_time.slice(0, 5))} value={tr.money(b.final_total ?? b.total)} />
      <Row label={b.pickup} value={b.drop_location} />
      <Link className="btn alt" href={`/driver/trip/${b.ref}`}>
        {b.status === "assigned" ? t("tripStart") : b.status === "ongoing" ? t("tripRunning") : t("bkTitle")}
      </Link>
    </div>
  );
}
