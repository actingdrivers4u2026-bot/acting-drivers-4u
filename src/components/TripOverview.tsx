"use client";

import Route from "./Route";
import { dayCount } from "@/lib/pricing/engine";
import { kindKey, toKey } from "@/lib/render";
import { useApp } from "./AppProvider";

export interface Overview {
  kind: "Hourly" | "Day" | "Hill";
  trip: string;
  from: string;
  to: string;
  date: string;
  time: string;
  hours?: number | null;
  endDate?: string | null;
  returnTime?: string | null;
  /** always in English, for the admin pages */
  en?: boolean;
  /** more short facts under the dates */
  extra?: string[];
}

/** Where and when of a trip, as two cards. Used before booking and on the booking's own page. */
export default function TripOverview({ kind, trip, from, to, date, time, hours, endDate, returnTime, en, extra = [] }: Overview) {
  const app = useApp();
  const tr = en ? app.trEn : app.tr;
  const { t } = tr;
  const day = kind !== "Hourly";
  const lastDay = endDate || date;
  // an hourly trip ends the booked hours after it starts, which may be the next day
  const later = day || !date || !time ? "" : new Date(Date.parse(`${date}T${time}:00Z`) + (hours ?? 0) * 3_600_000).toISOString();
  const end = day ? { date: lastDay, time: returnTime } : { date: later.slice(0, 10), time: later.slice(11, 16) };
  const facts = [day ? `${t("days")}: ${dayCount(date, lastDay)}` : `${hours} ${t("hrsu")}`, ...extra];
  return (
    <>
      <div className="card">
        <Route from={from} to={to} fromLabel={t("pickup")} toLabel={t(toKey(trip))} />
        <div className="rvtags">
          <span>{t(kindKey(kind))}</span>
          <span>{t(trip === "Round" ? "round" : "single")}</span>
        </div>
      </div>
      <div className="card">
        <div className="rvspan">
          <div>
            <small>{t("cStart")}</small>
            <span>{date && tr.date(date)}</span>
            <b>{time && tr.time(time)}</b>
          </div>
          <i aria-hidden="true">→</i>
          <div>
            <small>{t("cEnd")}</small>
            <span>{end.date && tr.date(end.date)}</span>
            <b>{end.time ? tr.time(end.time) : "-"}</b>
          </div>
        </div>
        <p className="rvfacts">{facts.join(" · ")}</p>
      </div>
    </>
  );
}
