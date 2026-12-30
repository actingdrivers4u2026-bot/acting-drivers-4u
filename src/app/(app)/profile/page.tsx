"use client";

import TripPin from "@/components/TripPin";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { SELF_EDIT_STATUSES } from "@/lib/driver";
import DriverDetails from "@/components/DriverDetails";
import BackToCustomer from "@/components/BackToCustomer";
import { DriverQrCard } from "@/components/DriverQr";
import DriverPhoto from "@/components/DriverPhoto";
import { waUrl } from "@/lib/render";
import { BusyOverlay } from "@/components/Loader";
import { TOUR_KEY } from "@/components/Tour";
import { useNative } from "@/lib/native";

export default function Profile() {
  const { cfg, tr, lang, langs, langNames, setLang, user, logout, refreshUser } = useApp();
  const [name, setName] = useState("");
  useEffect(() => setName(user?.name ?? ""), [user]);
  const approved = user?.driverStatus === "approved";
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<boolean | null>(null);
  const saveName = async () => {
    setSaving(true);
    setSaved(null);
    const r = await fetch("/api/me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) }).catch(() => null);
    if (r?.ok) await refreshUser();
    setSaved(!!r?.ok);
    setSaving(false);
  };
  const router = useRouter();
  const native = useNative(); // the tour is on the home screen of the app
  const registerAsDriver = async () => {
    const r = await fetch("/api/me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "driver" }) }).catch(() => null);
    if (!r?.ok) return;
    await refreshUser();
    router.push("/driver");
  };
  const { t } = tr;
  const canEdit = SELF_EDIT_STATUSES.includes(user?.driverStatus ?? "");
  const canChangeName = !user?.driverStatus || user.driverStatus === "incomplete" || canEdit;
  const initial = user?.name?.trim().charAt(0).toUpperCase() || "👤";
  const menu: [string, string, string | (() => void)][] = [];
  if (user?.isAdmin) menu.push(["🛠️", t("adminLink"), "/admin"]);
  if (approved) menu.push(["🚗", t("drvDashLink"), "/driver"]);
  if (user && !user.driverStatus && !user.isAdmin) menu.push(["🧑‍✈️", t("drvBecome"), registerAsDriver]);
  if (native && user && !user.isAdmin && !user.isDriver && !user.driverStatus) {
    menu.push(["🧭", t("tourAgain"), () => { try { localStorage.removeItem(TOUR_KEY); } catch { /* ignore */ } router.push("/"); }]);
  }
  menu.push(["📄", t("viewTerms"), "/terms"]);
  const row = (icon: string, label: string) => (
    <>
      <i aria-hidden="true">{icon}</i>
      <span>{label}</span>
      <b aria-hidden="true">›</b>
    </>
  );

  return (
    <div className="wrap">
      <div className="card">
        {user ? (
          <>
            <div className="phead">
              <span className="pavatar" aria-hidden="true">{initial}</span>
              <div>
                {user.name && <strong>{user.name}</strong>}
                <p className="hint">{t("loggedAs", { mobile: user.mobile })}</p>
              </div>
            </div>
            <label>
              <span>{t("yourName")}</span>
              <input value={name} maxLength={60} readOnly={!canChangeName} onChange={(e) => { setName(e.target.value); setSaved(null); }} />
            </label>
            {/* offered only once the name is different from the saved one */}
            {canChangeName && name.trim() !== (user.name ?? "") && <button className="btn" type="button" onClick={saveName} disabled={saving || !name.trim()}>{t("saveName")}</button>}
            {saved !== null && <p className={saved ? "hint ok" : "hint err"} role="status">{saved ? "✓ " + t("nameSaved") : t("tripErr")}</p>}
            <BusyOverlay show={saving} />
          </>
        ) : (
          user === null && <Link className="btn" href="/login?next=/profile">{t("loginBtn")}</Link>
        )}
      </div>
      <TripPin />
      {user?.driverStatus === "incomplete" && <div style={{ marginBottom: 14 }}><BackToCustomer /></div>}
      {canEdit && <DriverPhoto />}
      {user?.isDriver && <DriverQrCard />}
      {canEdit && <DriverDetails />}
      <div className="card">
        <h2>{t("profLang")}</h2>
        <div className="chips">
          {langs.map((c) => (
            <button key={c} type="button" aria-pressed={c === lang} onClick={() => setLang(c)}>
              {langNames[c]}
            </button>
          ))}
        </div>
      </div>
      <div className="card pmenu">
        {menu.map(([icon, label, to]) =>
          typeof to === "string" ? <Link key={label} href={to}>{row(icon, label)}</Link> : <button key={label} type="button" onClick={to}>{row(icon, label)}</button>,
        )}
      </div>
      <div className="card">
        <h2>{t("profContact")}</h2>
        <p className="big">{cfg.business.phoneDisplay}</p>
        <div className="ppair">
          <a className="btn alt" href={`tel:+${cfg.business.phone}`}>📞 {t("callUs")}</a>
          <a className="btn alt" target="_blank" rel="noopener noreferrer" href={waUrl(cfg, "")}>💬 {t("waUs")}</a>
        </div>
        {cfg.business.email && <a className="btn alt" href={`mailto:${cfg.business.email}`}>✉️ {cfg.business.email}</a>}
      </div>
      {user && <button className="btn alt plogout" type="button" onClick={logout}>{t("logout")}</button>}
      <p className="hint pabout">{t("about")}</p>
    </div>
  );
}
