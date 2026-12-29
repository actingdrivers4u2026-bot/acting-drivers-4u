"use client";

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
  const [approved, setApproved] = useState(false);
  useEffect(() => {
    if (!user) return;
    fetch("/api/driver/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setApproved(d?.status === "approved"))
      .catch(() => undefined);
  }, [user]);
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
  return (
    <div className="wrap">
      <div className="card">
        {user ? (
          <>
            <p className="hint">{t("loggedAs", { mobile: user.mobile })}</p>
            <label>
              <span>{t("yourName")}</span>
              <input value={name} maxLength={60} readOnly={!canChangeName} onChange={(e) => { setName(e.target.value); setSaved(null); }} />
            </label>
            {canChangeName && <button className="btn alt" type="button" onClick={saveName} disabled={saving || !name.trim()}>{t("saveName")}</button>}
            {saved !== null && <p className={saved ? "hint ok" : "hint err"} role="status">{saved ? "✓ " + t("nameSaved") : t("tripErr")}</p>}
            <BusyOverlay show={saving} />
          </>
        ) : (
          user === null && <Link className="btn" href="/login?next=/profile">{t("loginBtn")}</Link>
        )}
      </div>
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
      <div className="card">
        <h2>{t("profContact")}</h2>
        <p className="big">{cfg.business.phoneDisplay}</p>
        <a className="btn alt" style={{ marginTop: 0 }} href={`tel:+${cfg.business.phone}`}>
          {t("callUs")}
        </a>
        <a className="btn alt" target="_blank" rel="noopener noreferrer" href={waUrl(cfg, "")}>
          {t("waUs")}
        </a>
        {cfg.business.email && (
          <a className="btn alt" href={`mailto:${cfg.business.email}`}>
            ✉️ {cfg.business.email}
          </a>
        )}
      </div>
      {user?.isAdmin && (
        <Link className="btn" href="/admin">
          {t("adminLink")}
        </Link>
      )}
      {approved && (
        <Link className="btn" href="/driver">
          {t("drvDashLink")}
        </Link>
      )}
      <p className="hint">{t("about")}</p>
      <Link className="btn alt" href="/terms">
        {t("viewTerms")}
      </Link>
      {user && !user.driverStatus && !user.isAdmin && (
        <button className="btn alt" type="button" onClick={registerAsDriver}>{t("drvBecome")}</button>
      )}
      {native && user && !user.isAdmin && !user.isDriver && !user.driverStatus && (
        <button className="btn alt" type="button" onClick={() => { try { localStorage.removeItem(TOUR_KEY); } catch { /* ignore */ } router.push("/"); }}>{t("tourAgain")}</button>
      )}
      {user && <button className="btn alt" type="button" onClick={logout}>{t("logout")}</button>}
    </div>
  );
}
