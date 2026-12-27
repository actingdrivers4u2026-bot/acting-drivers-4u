"use client";

import { useEffect, useState, type FormEvent } from "react";
import { GEARS, LANGUAGES } from "@/lib/driver";
import { DriverAreaField } from "./AreaFields";
import { useApp } from "./AppProvider";
import { useFieldErrors } from "./fields";
import { BusyOverlay, PageLoader } from "./Loader";

interface Details {
  address: string; city: string; district: string; pincode: string; emergency_mobile: string;
  languages: string[]; gears: string[]; hill_experienced: boolean; experience_years: number | null;
}

/** The approved driver's own details, on the Profile page. */
export default function DriverDetails() {
  const { tr, districts, user } = useApp();
  const { t } = tr;
  const fieldErrors = useFieldErrors();
  const [d, setD] = useState<Details | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<"" | "saved" | "dErr">("");

  useEffect(() => {
    fetch("/api/driver/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((x) => x?.profile && setD(x.profile))
      .catch(() => undefined);
  }, []);

  if (!d) return <PageLoader />;
  const set = (p: Partial<Details>) => {
    setMsg("");
    setD({ ...d, ...p });
  };
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/driver/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...d, emergencyMobile: d.emergency_mobile, hillExperienced: d.hill_experienced, experienceYears: d.experience_years }),
      });
      setMsg(r.ok ? "saved" : "dErr");
    } catch {
      setMsg("dErr");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card" onSubmit={save} {...fieldErrors}>
      <BusyOverlay show={busy} />
      <h2>{t("you")}</h2>
      <label><span>{t("dAddr")}</span><input required minLength={5} maxLength={200} value={d.address} onChange={(e) => set({ address: e.target.value })} /></label>
      <label>
        <span>{t("dDistrict")}</span>
        <select required value={d.district} onChange={(e) => set({ district: e.target.value })}>
          <option value="">{t("pickDistrict")}</option>
          {districts.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
      </label>
      <DriverAreaField district={d.district} value={d.city} onChange={(city) => set({ city })} />
      <div>
        <label><span>{t("dPin")}</span><input required inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} value={d.pincode} onChange={(e) => set({ pincode: e.target.value })} /></label>
      </div>
      <label style={{ marginTop: 12 }}><span>{t("dEmerg")}</span><input required type="tel" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} value={d.emergency_mobile} data-msg={t("fEmergency")} ref={(el) => el?.setCustomValidity(d.emergency_mobile === user?.mobile ? t("fEmergency") : "")} onChange={(e) => { e.target.setCustomValidity(e.target.value === user?.mobile ? t("fEmergency") : ""); set({ emergency_mobile: e.target.value }); }} /></label>
      <label>
        <span>{t("dExp")}</span>
        <select required value={d.experience_years ?? ""} onChange={(e) => set({ experience_years: Number(e.target.value) })}>
          <option value="">{t("dExpPick")}</option>
          {Array.from({ length: Math.max(40, d.experience_years ?? 0) + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label className="chk"><input type="checkbox" checked={d.hill_experienced} onChange={(e) => set({ hill_experienced: e.target.checked })} /><span>{t("dHill")}</span></label>
      <label style={{ marginBottom: 0 }}><span>{t("dLang")}</span></label>
      <div className="chips">
        {LANGUAGES.map((l) => <button key={l} type="button" aria-pressed={d.languages.includes(l)} onClick={() => set({ languages: toggle(d.languages, l) })}>{t(l)}</button>)}
      </div>
      <label style={{ margin: "12px 0 0" }}><span>{t("dGears")}</span></label>
      <div className="chips">
        {GEARS.map((g) => <button key={g} type="button" aria-pressed={d.gears.includes(g)} onClick={() => set({ gears: toggle(d.gears, g) })}>{t(g === "Manual" ? "manual" : "auto")}</button>)}
      </div>
      {msg && <p className={msg === "saved" ? "hint" : "hint err"}>{msg === "saved" ? "✅ " + t("drvSaved") : t("dErr")}</p>}
      <button className="btn" type="submit" disabled={busy || !d.languages.length || !d.gears.length}>{t("drvSave")}</button>
      <p className="hint">{t("drvLocked")}</p>
    </form>
  );
}
