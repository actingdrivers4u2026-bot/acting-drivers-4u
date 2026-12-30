"use client";

import { trackLead } from "@/lib/trackLead";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useApp } from "@/components/AppProvider";
import { Breakup, Row } from "@/components/ui";
import { calculateActual, type PackageKind, type TripType } from "@/lib/pricing/engine";
import { customerWaUrl, kindKey, priceShareText } from "@/lib/render";
import { localNow } from "@/lib/time";

interface Custom {
  id: number;
  title: string;
  amount: string;
}
const num = (s: string) => (Number(s) > 0 ? Number(s) : 0);
const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick}>
    {children}
  </button>
);

export default function Calculator() {
  const { cfg, tr, lang, user } = useApp();
  const { t } = tr;
  const [kind, setKind] = useState<PackageKind>("Hourly");
  const [trip, setTrip] = useState<TripType>("Round");
  const [sd, setSd] = useState("");
  const [st, setSt] = useState("");
  const [ed, setEd] = useState("");
  const [et, setEt] = useState("");
  const [extraH, setExtraH] = useState("");
  const [bus, setBus] = useState("");
  const [fixed, setFixed] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState<Custom[]>([]);
  const [mob, setMob] = useState("");

  useEffect(() => {
    const a = localNow(cfg);
    const b = localNow(cfg, 3);
    setSd(a.date); setSt(a.time); setEd(b.date); setEt(b.time);
  }, [cfg]);

  const day = kind !== "Hourly";
  const single = trip === "Single";
  const res = useMemo(() => {
    if (!sd || !st || !ed || !et) return null;
    const extras = [
      ...cfg.extras.map((x) => ({ title: x.name[lang] ?? x.name.en, amount: num(fixed[x.id] ?? "") })),
      ...custom.map((c) => ({ title: c.title.trim() || t("cOtherL"), amount: num(c.amount) })),
    ].filter((x) => x.amount > 0);
    return calculateActual(cfg, {
      kind, trip, startDate: sd, startTime: st, endDate: ed, endTime: et,
      actualBus: single ? num(bus) || undefined : undefined,
      extraHours: day ? num(extraH) : undefined,
      extras,
    });
  }, [cfg, kind, trip, sd, st, ed, et, bus, extraH, fixed, custom, lang, single, day, t]);

  const ok = res && !res.error ? res : null;
  // a price worked out by a logged-in customer goes on the office's follow-up list, once they stop typing
  const total = ok?.total;
  useEffect(() => {
    if (!user || !total) return;
    const id = setTimeout(() => trackLead("price", { kind, date: sd, time: st, total }), 2000);
    return () => clearTimeout(id);
  }, [user, total, kind, sd, st]);
  const h = (m: number) => t("durFmt", { h: Math.floor(m / 60), m: m % 60 });
  const fmt = (d: string, tm: string) => `${tr.date(d)} ${tr.time(tm)}`;
  const info: [string, string][] = ok
    ? [
        [t("cDur"), h(ok.tripMinutes)],
        ...(ok.billedHours != null ? ([[t("cBilled"), `${ok.billedHours} ${t("hrsu")}`]] as [string, string][]) : []),
        ...(ok.days != null ? ([[t("days"), String(ok.days)]] as [string, string][]) : []),
      ]
    : [];
  const shareUrl = ok
    ? customerWaUrl(
        cfg,
        priceShareText(tr, [[t("cPkg"), t(kindKey(kind))], [t("cStart"), fmt(sd, st)], [t("cEnd"), fmt(ed, et)], ...info], ok.lines, ok.total),
        mob,
      )
    : "";

  return (
    <div className="wrap">
      <p className="hint">{t("calcSub")}</p>
      <div className="card">
        <h2>{t("cPkg")}</h2>
        <div className="chips">
          {(["Hourly", "Day", "Hill"] as PackageKind[]).map((k) => (
            <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
              {t(k === "Hourly" ? "segLocal" : k === "Day" ? "segOut" : "segHill")}
            </Chip>
          ))}
        </div>
        <div className="chips" style={{ marginTop: 10 }}>
          {(["Round", "Single"] as TripType[]).map((x) => (
            <Chip key={x} on={trip === x} onClick={() => setTrip(x)}>
              {t(x === "Round" ? "round" : "single")}
            </Chip>
          ))}
        </div>
      </div>
      <div className="card">
        <h2>{t("cStart")}</h2>
        <div className="two">
          <label><span>{t("date")}</span><input type="date" value={sd} onChange={(e) => setSd(e.target.value)} /></label>
          <label><span>{t("time")}</span><input type="time" value={st} onChange={(e) => setSt(e.target.value)} /></label>
        </div>
      </div>
      <div className="card">
        <h2>{t("cEnd")}</h2>
        <div className="two">
          <label><span>{t("date")}</span><input type="date" value={ed} onChange={(e) => setEd(e.target.value)} /></label>
          <label><span>{t("time")}</span><input type="time" value={et} onChange={(e) => setEt(e.target.value)} /></label>
        </div>
      </div>
      {(day || single) && (
        <div className="card">
          {day && (
            <label>
              <span>{t("cExtra")}</span>
              <input type="number" min="0" step="0.5" inputMode="decimal" value={extraH} onChange={(e) => setExtraH(e.target.value)} />
            </label>
          )}
          {single && (
            <label>
              <span>{t("cBus")}</span>
              <input type="number" min="0" inputMode="numeric" value={bus} onChange={(e) => setBus(e.target.value)} />
            </label>
          )}
        </div>
      )}
      <div className="card">
        <h2>{t("cOther")}</h2>
        {cfg.extras.map((x) => (
          <label key={x.id}>
            <span>{(x.name[lang] ?? x.name.en) + ` (${cfg.currency})`}</span>
            <input type="number" min="0" inputMode="numeric" value={fixed[x.id] ?? ""} onChange={(e) => setFixed({ ...fixed, [x.id]: e.target.value })} />
          </label>
        ))}
        {custom.map((c) => (
          <div className="xrow" key={c.id}>
            <input type="text" placeholder={t("cTitleP")} value={c.title} onChange={(e) => setCustom(custom.map((x) => (x.id === c.id ? { ...x, title: e.target.value } : x)))} />
            <input type="number" min="0" inputMode="numeric" placeholder={t("cAmtP")} value={c.amount} onChange={(e) => setCustom(custom.map((x) => (x.id === c.id ? { ...x, amount: e.target.value } : x)))} />
            <button type="button" className="xdel" aria-label={t("cDel")} onClick={() => setCustom(custom.filter((x) => x.id !== c.id))}>×</button>
          </div>
        ))}
        <button className="btn alt" type="button" onClick={() => setCustom([...custom, { id: Date.now() + custom.length, title: "", amount: "" }])}>
          {t("cAdd")}
        </button>
      </div>
      <div className="card">
        <label>
          <span>{t("cMob")}</span>
          <input type="tel" maxLength={10} inputMode="numeric" value={mob} onChange={(e) => setMob(e.target.value.replace(/\D/g, ""))} />
        </label>
      </div>
      {res?.error && <p className="hint err">{t("cErr")}</p>}
      {ok && (
        <>
          <div className="card">{info.map(([l, v], i) => <Row key={i} label={l} value={v} />)}</div>
          <div className="card">
            <h2>{t("pbTitle")}</h2>
            <Breakup lines={ok.lines} total={ok.total} />
          </div>
          <p className="hint">{t("cRound")}</p>
          <a className="btn" target="_blank" rel="noopener noreferrer" href={shareUrl}>
            {t("share")}
          </a>
        </>
      )}
    </div>
  );
}
