"use client";

import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { Row } from "@/components/ui";
import { maxHourlyHours, priceForHours } from "@/lib/pricing/engine";

export default function Package() {
  const { cfg, tr } = useApp();
  const { t } = tr;
  const min = cfg.hourly.minHours;
  const max = maxHourlyHours(cfg);
  const hours = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const per = ` / ${t("hrsu")}`;
  return (
    <div className="wrap">
      <Link className="btn" href="/calculator" style={{ marginBottom: 14 }}>
        {t("btnCalc")}
      </Link>
      <div className="card">
        <h2>{t("pkLocal")}</h2>
        {hours.map((h) => (
          <Row key={h} label={`${h} ${t("hrsu")}`} value={tr.money(priceForHours(cfg, h).amount)} />
        ))}
        <Row label={t("pkDayRow", { from: max + 1 })} value={tr.money(cfg.fullDay.price)} />
        <Row label={t("pkExtraHr")} value={tr.money(cfg.fullDay.extraHourRate) + per} />
      </div>
      <div className="card">
        <h2>{t("pkOut")}</h2>
        <Row label={t("pkOutRow")} value={tr.money(cfg.fullDay.price)} />
        <Row label={t("pkExtraHr")} value={tr.money(cfg.fullDay.extraHourRate) + per} />
      </div>
      <div className="card">
        <h2>{t("pkHill")}</h2>
        <Row label={t("pkHillRow")} value={tr.money(cfg.hillStation.price)} />
        <Row label={t("pkHillExtra")} value={tr.money(cfg.hillStation.extraHourRate) + per} />
      </div>
      <div className="card">
        <h2>{t("pkExtraT")}</h2>
        <ul className="list">
          {tr.list("pkExtra").map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </div>
      <p className="notice">{t("stayNote")}</p>
      <Link className="btn alt" href="/terms">
        {t("viewTerms")}
      </Link>
    </div>
  );
}
