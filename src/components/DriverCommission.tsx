"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { Row } from "./ui";

interface Data {
  due: number; ledger: LedgerTrip[]; blocked: boolean; pct: number; maxTrips: number; maxAmount: number; freeLeft: number;
}
interface LedgerTrip { ref: string; date: string; total: number; commission: number; paid: number; remaining: number }

/** The driver's commission account. The balance on the dashboard; each trip is on My trips → Completed. */
export default function DriverCommission() {
  const { tr, cfg } = useApp();
  const { t } = tr;
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => {
    fetch("/api/driver/commission", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setD)
      .catch(() => undefined);
  }, []);
  if (!d) return null;
  const unpaid = d.ledger.filter((x) => x.remaining > 0).length;
  return (
    <div className="card">
      <h2>{t("cmTitle")}</h2>
      <p className="hint">{t("cmRate", { x: d.pct })}</p>
      {d.freeLeft > 0 && <p className="hint ok">{t("cmFree", { x: d.freeLeft })}</p>}
      {/* only what is still to be paid */}
      <Row label={t("cmBalance")} value={tr.money(d.due)} />
      {d.blocked ? (
        <p className="hint err">{t("cmBlocked")}</p>
      ) : (
        <p className="hint">{t("cmRoom", { n: Math.max(0, d.maxTrips - unpaid), amt: tr.money(Math.max(0, d.maxAmount - d.due)) })}</p>
      )}
      {d.due > 0 && <a className="btn alt" href={`tel:+${cfg.business.phone}`}>{t("callUs")}</a>}
      {d.ledger.length > 0 && <Link className="btn alt" href="/driver/trips?view=completed">{t("cmTrips")} →</Link>}
    </div>
  );
}
