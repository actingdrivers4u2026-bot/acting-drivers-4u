"use client";

import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { Row } from "@/components/ui";
import { kindKey, toKey } from "@/lib/render";
import { ListEnd, ListSkeleton, usePaged } from "@/components/usePaged";

interface Item {
  ref: string;
  status: string;
  kind: "Hourly" | "Day" | "Hill";
  start_date: string;
  start_time: string;
  end_date: string | null;
  pickup: string;
  drop_location: string;
  trip_type?: string;
  total: number;
}

const STATUS: Record<string, string> = {
  new: "statusNew", assigned: "statusAssigned", ongoing: "statusOngoing", cancelled: "statusCancelled", completed: "statusCompleted",
};

export default function Bookings() {
  const { tr, bookings, user } = useApp();
  const { t } = tr;
  const mobile = user?.mobile;
  const list = usePaged<Item>(user ? "/api/me/bookings" : null, mobile ?? "");
  const items = list.items;
  const nodb = !!list.data.nodb;

  // Only the logged-in person's bookings are shown. Several people can use one phone, so bookings saved
  // on the phone are used only when there is no database, and only those made with this login.
  const local = mobile && nodb ? bookings.filter((b) => b.mobile === mobile) : [];
  return (
    <div className="wrap">
      {user === null && (
        <div className="card">
          <p className="hint">{t("bkLoginHint")}</p>
          <Link className="btn" href="/login?next=/bookings">{t("loginBtn")}</Link>
        </div>
      )}
      {(user === undefined || (user && !items && !list.error)) && <ListSkeleton />}
      {user && list.error && <p className="hint err">{t("bkLoadErr")}</p>}
      {user &&
        items?.map((b) => (
          <div className="card" key={b.ref}>
            <h2>{t(kindKey(b.kind))}</h2>
            <Row label={t("bkRef")} value={b.ref} />
            <Row label={t("bkStatus")} value={t(STATUS[b.status] ?? "statusNew")} />
            <Row
              label={b.kind === "Hourly" ? t("date") : t("dates")}
              value={tr.date(b.start_date) + (b.end_date && b.end_date !== b.start_date ? " - " + tr.date(b.end_date) : "") + ", " + tr.time(b.start_time.slice(0, 5))}
            />
            <Row label={t("pickup")} value={b.pickup} />
            <Row label={t(toKey(b.trip_type))} value={b.drop_location} />
            <Row label={t("approx")} value={tr.money(b.total)} />
            <Link className="btn alt" href={`/booking/${b.ref}`}>{t("bkTitle")}</Link>
          </div>
        ))}
      <ListEnd list={list} />
      {user && items?.length === 0 && local.length === 0 && <p className="hint">{t("bkEmpty")}</p>}
      {local.map((b) => (
          <div className="card" key={b.ref}>
            <h2>{t(kindKey(b.kind))}</h2>
            <Row label={t("bkRef")} value={b.ref} />
            <Row
              label={b.kind === "Hourly" ? t("date") : t("dates")}
              value={tr.date(b.date) + (b.endDate && b.endDate !== b.date ? " - " + tr.date(b.endDate) : "")}
            />
            <Row label={t("pickup")} value={b.from} />
            <Row label={t(toKey(b.trip))} value={b.to} />
            <Row label={t("approx")} value={tr.money(b.total)} />
            <Link className="btn alt" href={`/booking/${b.ref}?t=${b.token}`}>{t("bkTitle")}</Link>
          </div>
      ))}
      <p className="hint">{t("bkNote")}</p>
    </div>
  );
}
