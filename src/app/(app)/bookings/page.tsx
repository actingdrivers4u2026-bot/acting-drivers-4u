"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import BookAgain from "@/components/BookAgain";
import { useNative } from "@/lib/native";
import { Empty, Row } from "@/components/ui";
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
  final_total?: number | null;
}

const STATUS: Record<string, string> = {
  new: "statusNew", assigned: "statusAssigned", ongoing: "statusOngoing", cancelled: "statusCancelled", completed: "statusCompleted",
};

export default function Bookings() {
  const { tr, bookings, user } = useApp();
  const native = useNative();
  const { t } = tr;
  const mobile = user?.mobile;
  const [group, setGroup] = useState<"active" | "done" | "cancelled">("active");
  const list = usePaged<Item>(user ? `/api/me/bookings?group=${group}` : null, mobile ?? "");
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
      {user && !nodb && (
        <div className="seg">
          {([["active", "trActive"], ["done", "statusCompleted"], ["cancelled", "statusCancelled"]] as const).map(([g, key]) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>{t(key)}</button>
          ))}
        </div>
      )}
      {(user === undefined || (user && !items && !list.error)) && <ListSkeleton />}
      {user && list.error && <p className="hint err">{t("bkLoadErr")}</p>}
      {user &&
        items?.map((b) => (
          <div className="card" key={b.ref}>
            {b.status === "ongoing" && <span className="livetag">LIVE</span>}
            <div className="headrow bkhead">
              <h2>{b.ref} · {t(kindKey(b.kind))}</h2>
              <span className={b.status === "cancelled" ? "badge no" : "badge"}>{t(STATUS[b.status] ?? "statusNew")}</span>
            </div>
            <ol className="rvroute">
              <li>
                <small>{t("pickup")}</small>
                <b>{b.pickup}</b>
              </li>
              <li>
                <small>{t(toKey(b.trip_type))}</small>
                <b>{b.drop_location}</b>
              </li>
            </ol>
            <div className="bkfoot">
              <div>
                <b>{tr.date(b.start_date)}{b.end_date && b.end_date !== b.start_date ? " - " + tr.date(b.end_date) : ""}</b>
                <small>{tr.time(b.start_time.slice(0, 5))}</small>
              </div>
              {/* a finished trip shows the billed amount; anything else is still an estimate */}
              <div className="bkamt">
                {b.status !== "completed" && <small>{t("approx")}</small>}
                <strong>{tr.money(b.status === "completed" ? (b.final_total ?? b.total) : b.total)}</strong>
              </div>
            </div>
            {/* side by side once there is something to book again */}
            <div className="bkbtns">
              <Link className="btn alt" href={`/booking/${b.ref}`}>{t("bkTitle")}</Link>
              {(b.status === "completed" || b.status === "cancelled") && <BookAgain refId={b.ref} />}
            </div>
          </div>
        ))}
      <ListEnd list={list} />
      {user && items?.length === 0 && local.length === 0 && (
        <Empty
          icon={group === "active" ? "🗓️" : group === "done" ? "🏁" : "🚫"}
          title={t(group === "active" ? "bkNoneTitle" : group === "done" ? "bkDoneNoneTitle" : "bkCancNoneTitle")}
          text={t(group === "active" ? "bkNoneText" : group === "done" ? "bkDoneNoneText" : "bkCancNoneText")}
        >
          {group === "active" && <Link className="btn" href={native === false ? "/home" : "/"}>{t("bkBookNow")}</Link>}
        </Empty>
      )}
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
      {!!(items?.length || local.length) && <p className="hint">{t("bkNote")}</p>}
    </div>
  );
}
