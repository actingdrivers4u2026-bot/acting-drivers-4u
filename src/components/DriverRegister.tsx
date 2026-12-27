"use client";

import SupportEmail from "./SupportEmail";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ChangeEvent } from "react";
import { ageOn, GEARS, LANGUAGES } from "@/lib/driver";
import { todayLocal } from "@/lib/time";
import { compress } from "@/lib/compress";
import { PhotoPick, useFieldErrors } from "./fields";
import { DriverAreaField } from "./AreaFields";
import { useApp } from "./AppProvider";
import { BusyOverlay, PageLoader } from "@/components/Loader";

interface Profile {
  dob: string; gender: string; address: string; district: string; city: string; pincode: string; licence_no: string; licence_expiry: string;
  aadhaar_last4: string; experience_years: number; languages: string[]; gears: string[]; hill_experienced: boolean; emergency_mobile: string;
}
interface Note { message: string; at: string }
type Status =
  | { s: "loading" }
  | { s: "form"; edit?: Profile }
  | { s: "status"; status: string; notes?: Note[]; profile?: Profile }
  | { s: "nodb" };

const MSG: Record<string, string> = { ALREADY_REGISTERED: "dExists", NO_DB: "dNoDb", NOT_LOGGED_IN: "dNeedLogin", INVALID_FILE: "dErrFile" };

export default function DriverRegister() {
  const { tr, user, districts, cfg, refreshUser } = useApp();
  const { t } = tr;
  // Until changed on screen, both come from the saved application.
  const [district, setDistrict] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const [st, setSt] = useState<Status>({ s: "loading" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [langs, setLangs] = useState<string[]>(["Tamil"]);
  const [gears, setGears] = useState<string[]>(["Manual"]);
  const [hill, setHill] = useState(false);
  const [consent, setConsent] = useState(false);
  const [files, setFiles] = useState<Record<string, File | undefined>>({});

  const fieldErrors = useFieldErrors();
  const formRef = useRef<HTMLFormElement>(null);
  const [left, setLeft] = useState(1);

  // Rules the input attributes cannot express (the server checks the same ones), then count what is still missing.
  const recount = () => {
    const form = formRef.current;
    if (!form) return;
    const today = todayLocal(cfg);
    const rule = (name: string, ok: (v: string) => boolean, msg: string) => {
      const el = form.elements.namedItem(name) as HTMLInputElement | null;
      if (!el) return;
      el.dataset.msg = t(msg);
      el.setCustomValidity(!el.value || ok(el.value) ? "" : t(msg));
    };
    rule("dob", (v) => ageOn(v, today) >= 21 && ageOn(v, today) <= 70, "fAge");
    rule("licenceNo", (v) => /^[A-Z]{2}[0-9A-Z]{11,14}$/.test(v.replace(/[\s-]/g, "").toUpperCase()), "fLicence");
    rule("licenceExpiry", (v) => v > today, "fExpiry");
    rule("emergencyMobile", (v) => /^[6-9]\d{9}$/.test(v) && v !== user?.mobile, "fEmergency");
    const bad = Array.from(form.elements as unknown as HTMLInputElement[]).filter((el) => el.willValidate && !el.validity.valid).length;
    setLeft(bad + (langs.length ? 0 : 1) + (gears.length ? 0 : 1));
  };
  useEffect(recount);
  // Dropdowns are counted on "change" only: redrawing on their earlier "input" event undoes the choice (see the form tag).

  useEffect(() => {
    if (!user) return;
    fetch("/api/driver/me", { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 503) return setSt({ s: "nodb" });
        const d = await r.json();
        if (!d.registered) return setSt({ s: "form" });
        setSt({ s: "status", status: d.status, notes: d.notes, profile: d.profile });
      })
      .catch(() => setSt({ s: "form" }));
  }, [user]);

  if (user === undefined) return <PageLoader />;
  if (user === null || !user.name) {
    return (
      <div className="wrap">
        <div className="card">
          <p>{t("dNeedLogin")}</p>
          <Link className="btn" href="/login?next=/driver/register">{t("loginBtn")}</Link>
        </div>
      </div>
    );
  }
  if (st.s === "loading") return <PageLoader />;
  if (st.s === "nodb") return <div className="wrap"><div className="card"><p className="hint err">{t("dNoDb")}</p></div></div>;
  if (st.s === "status") {
    const key = { pending: "dPending", approved: "dApproved", rejected: "dRejected", suspended: "dSuspended", needs_update: "dNeedsUpdate", hold: "dHold" }[st.status] ?? "dPending";
    const editable = (st.status === "pending" || st.status === "needs_update" || st.status === "rejected") && st.profile;
    return (
      <div className="wrap">
        <div className="card">
          <h2>{t("drvRegTitle")}</h2>
          <p>{t(key)}</p>
          {st.notes && st.notes.length > 0 && (
            <>
              <h2>{t("dFeedback")}</h2>
              {st.notes.map((n, i) => <p key={i} className="hint" style={{ margin: "4px 0" }}>{n.message}</p>)}
            </>
          )}
          {editable && <button className="btn" type="button" onClick={() => { setLangs(st.profile!.languages); setGears(st.profile!.gears); setHill(st.profile!.hill_experienced); setSt({ s: "form", edit: st.profile }); }}>{t("dUpdateBtn")}</button>}
          <a className="btn alt" href={`tel:+${cfg.business.phone}`}>{t("callUs")}</a>
          <SupportEmail />
        </div>
      </div>
    );
  }

  const toggle = (list: string[], set: (v: string[]) => void, v: string) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const edit = st.s === "form" ? st.edit : undefined;
  const pick = (k: string) => (e: ChangeEvent<HTMLInputElement>) => setFiles((f) => ({ ...f, [k]: e.target.files?.[0] }));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    if ((!edit && (!files.photo || !files.licence)) || langs.length === 0 || gears.length === 0 || !consent) return setErr(t("dErr"));
    setBusy(true);
    setErr("");
    try {
      const f = new FormData(e.currentTarget);
      f.set("name", user.name ?? "");
      langs.forEach((l) => f.append("languages", l));
      gears.forEach((g) => f.append("gears", g));
      f.set("hillExperienced", String(hill));
      f.set("consent", String(consent));
      for (const k of ["photo", "licence"]) if (files[k]) f.set(k, await compress(files[k] as File), `${k}.jpg`); else f.delete(k);
      if (files.photo) f.set("thumb", await compress(files.photo, 256, 0.75), "thumb.jpg");
      const res = await fetch(edit ? "/api/driver/update" : "/api/driver/register", { method: "POST", body: f });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setSt({ s: "status", status: "pending" });
        return void refreshUser(); // switches the menu to the driver one
      }
      setErr(t(MSG[d.error] ?? "dErr"));
    } catch {
      setErr(t("dErrFile"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="wrap" onSubmit={submit} ref={formRef} {...fieldErrors} onInputCapture={(e) => { if (!(e.target instanceof HTMLSelectElement)) recount(); }} onChangeCapture={recount}>
      <BusyOverlay show={busy} />
      <p className="hint">{t("drvRegSub")}</p>
      <div className="card">
        <h2>{t("you")}</h2>
        <label><span>{t("name")}</span><input value={user.name ?? ""} readOnly /></label>
        <label><span>{t("mobile")}</span><input value={user.mobile} readOnly /></label>
        <label><span>{t("dDob")}</span><input name="dob" type="date" required defaultValue={edit?.dob} /></label>
        <label>
          <span>{t("dGender")}</span>
          <select name="gender" required defaultValue={edit?.gender ?? "Man"}><option value="Man">{t("gMan")}</option><option value="Woman">{t("gWoman")}</option></select>
        </label>
        <label><span>{t("dAddr")}</span><input name="address" defaultValue={edit?.address} required minLength={5} maxLength={200} autoComplete="street-address" /></label>
        <label>
          <span>{t("dDistrict")}</span>
          <select name="district" required defaultValue={edit?.district ?? ""} onChange={(e) => setDistrict(e.target.value)}>
            <option value="">{t("pickDistrict")}</option>
            {districts.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <DriverAreaField district={district ?? edit?.district ?? ""} value={city ?? edit?.city ?? ""} onChange={setCity} />
        <div>
          <label><span>{t("dPin")}</span><input name="pincode" defaultValue={edit?.pincode} required inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} /></label>
        </div>
        <label><span>{t("dEmerg")}</span><input name="emergencyMobile" defaultValue={edit?.emergency_mobile} required type="tel" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} /></label>
      </div>

      <div className="card">
        <h2>{t("dLic")}</h2>
        <label><span>{t("dLic")}</span><input name="licenceNo" defaultValue={edit?.licence_no} required maxLength={24} autoCapitalize="characters" /></label>
        <label><span>{t("dLicExp")}</span><input name="licenceExpiry" type="date" required defaultValue={edit?.licence_expiry} /></label>
        <label><span>{t("dAad")}</span><input name="aadhaarLast4" defaultValue={edit?.aadhaar_last4} required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} /></label>
      </div>

      <div className="card">
        <h2>{t("drvExp")}</h2>
        <label><span>{t("dExp")}</span><select name="experienceYears" required defaultValue={edit?.experience_years ?? ""}>
            <option value="">{t("dExpPick")}</option>
            {/* 0 to 40; an older saved value above 40 stays selectable */}
            {Array.from({ length: Math.max(40, edit?.experience_years ?? 0) + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
          </select></label>
        <label className="chk"><input type="checkbox" checked={hill} onChange={(e) => setHill(e.target.checked)} /><span>{t("dHill")}</span></label>
        <label style={{ marginBottom: 0 }}><span>{t("dLang")}</span></label>
        <div className="chips">
          {LANGUAGES.map((l) => (
            <button key={l} type="button" aria-pressed={langs.includes(l)} onClick={() => toggle(langs, setLangs, l)}>{t(l)}</button>
          ))}
        </div>
        <label style={{ margin: "12px 0 0" }}><span>{t("dGears")}</span></label>
        <div className="chips">
          {GEARS.map((g) => (
            <button key={g} type="button" aria-pressed={gears.includes(g)} onClick={() => toggle(gears, setGears, g)}>{t(g === "Manual" ? "manual" : "auto")}</button>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>{t("dPhoto")}</h2>
        <PhotoPick icon="🤳" title={t("dSelfie")} file={files.photo} capture="user" required={!edit} onChange={pick("photo")} />
        <PhotoPick icon="🪪" title={t("dLicPhoto")} file={files.licence} required={!edit} onChange={pick("licence")} />
        <p className="hint">{t("dPhotoNote")}</p>
        {edit && <p className="hint">{t("dKeepPhotos")}</p>}
      </div>

      <div className="card consent">
        <label className="chk"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required /><span>{t("dConsent")}</span></label>
      </div>
      {err && <p className="hint err">{err}</p>}
      <button className="btn" type="submit" disabled={busy || left > 0}>{edit ? t("dResubmit") : t("dSubmit")}</button>
      {left > 0 && <p className="hint" style={{ textAlign: "center" }}>{t("fLeft", { n: left })}</p>}
    </form>
  );
}
