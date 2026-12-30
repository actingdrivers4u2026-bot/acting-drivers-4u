"use client";

import { useCallback, useEffect, useState } from "react";
import { toKey } from "@/lib/render";
import { useApp } from "./AppProvider";
import { PageLoader } from "./Loader";
import { Row, Verified } from "./ui";

interface View {
  status: string;
  trip: { date: string; time: string; tripType: string; from: string; to: string; car: string; vehicleNo: string | null; startedAt: string | null } | null;
  driver: { name: string; mobile: string; verified: boolean; hasPhoto: boolean } | null;
}
const STATUS: Record<string, string> = { new: "statusNew", assigned: "statusAssigned", ongoing: "statusOngoing", completed: "statusCompleted", cancelled: "statusCancelled" };

/** What a family member sees from the shared link. No login. */
export default function SharedTrip({ refId, k }: { refId: string; k: string }) {
  const { tr, cfg } = useApp();
  const { t } = tr;
  const [v, setV] = useState<View | null>(null);
  const [fail, setFail] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/share/${refId}?k=${encodeURIComponent(k)}`, { cache: "no-store" });
      if (r.ok) setV(await r.json());
      else if (r.status === 404) setFail(true);
    } catch {
      /* keep what is on screen */
    }
  }, [refId, k]);
  useEffect(() => {
    load();
    const tick = () => { if (!document.hidden) load(); };
    const id = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [load]);

  if (fail) return <div className="wrap"><div className="card"><p className="hint err">{t("bkNotFound")}</p></div></div>;
  if (!v) return <PageLoader />;
  return (
    <div className="wrap">
      <div className="card">
        {v.status === "ongoing" && <span className="livetag">LIVE</span>}
        <h2>{t("shTitle")}</h2>
        <Row label={t("bkStatus")} value={t(STATUS[v.status] ?? "statusNew")} />
        {v.trip && (
          <>
            <Row label={t("date")} value={tr.date(v.trip.date) + ", " + tr.time(v.trip.time)} />
            <Row label={t("pickup")} value={v.trip.from} />
            <Row label={t(toKey(v.trip.tripType))} value={v.trip.to} />
            {(v.trip.car || v.trip.vehicleNo) && <Row label={t("car")} value={[v.trip.car, v.trip.vehicleNo].filter(Boolean).join(", ")} />}
          </>
        )}
        {!v.trip && <p className="hint">{t("shOver")}</p>}
      </div>
      {v.driver && (
        <div className="card">
          <div className="headrow">
            <h2>{t("drvDetails")}</h2>
            {v.driver.verified && <Verified label={t("verified")} />}
          </div>
          {v.driver.hasPhoto && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="dphoto" alt="" src={`/api/share/${refId}/photo?k=${encodeURIComponent(k)}`} />
          )}
          <Row label={t("name")} value={v.driver.name} />
          <Row label={t("mobile")} value={v.driver.mobile} />
          <a className="btn" href={`tel:+${cfg.business.countryCode}${v.driver.mobile}`}>{t("drvCall")}</a>
        </div>
      )}
      <a className="btn alt" href={`tel:+${cfg.business.phone}`}>{t("callUs")}</a>
    </div>
  );
}
