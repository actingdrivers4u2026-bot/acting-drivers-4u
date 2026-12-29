"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useApp } from "./AppProvider";
import Brand from "./Brand";
import { BusyOverlay } from "./Loader";
import LoginExtras from "./LoginExtras";
import { useFieldErrors } from "./fields";
import { isNativeApp } from "@/lib/native";

/**
 * After login everyone lands on their own dashboard (admin, driver, or home for customers). The exceptions are
 * links to one particular thing: a booking being made or viewed, or a trip.
 */
const KEEP = /^\/(review|book|booking\/|driver\/trip\/|admin\/)/;
const homeFor = (u: { isAdmin?: boolean; isDriver?: boolean; driverStatus?: string | null }, next: string) => {
  if (u.isAdmin) return next.startsWith("/admin/") ? next : "/admin";
  const driver = !!(u.isDriver || u.driverStatus);
  // in a browser "/" is the page about the app, so a customer goes straight to booking
  const home = driver ? "/driver" : isNativeApp() ? "/" : "/home";
  if (!KEEP.test(next) || next.startsWith("/admin/")) return home;
  // Drivers do not book, and only drivers have trips.
  return next.startsWith("/driver/") === driver || next.startsWith("/booking/") ? next : home;
};

export default function LoginForm({ next, asDriver = false }: { next: string; asDriver?: boolean }) {
  const { tr, user, refreshUser } = useApp();
  const { t } = tr;
  const router = useRouter();
  const fieldErrors = useFieldErrors();
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"mobile" | "code">("mobile");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState<"customer" | "driver">(asDriver ? "driver" : "customer");

  useEffect(() => {
    if (!user?.name) return;
    // came to register as a driver, but this number is already a customer: Profile has "Become a driver"
    const customer = !user.isAdmin && !user.isDriver && !user.driverStatus;
    router.replace(asDriver && customer ? "/profile" : homeFor(user, next));
  }, [user, next, asDriver, router]);

  const post = async (url: string, body: object) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { res, data: await res.json().catch(() => ({})) };
  };

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    setResending(true);
    setErr("");
    try {
      const { res, data } = await post("/api/auth/send", { mobile });
      if (!res.ok) return setErr(t(res.status === 429 ? "otpLimit" : "otpFail"));
      setCode("");
      setStep("code");
    } catch {
      setErr(t("otpFail"));
    } finally {
      setBusy(false);
      setResending(false);
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const { res } = await post("/api/auth/verify", { mobile, code });
      if (!res.ok) return setErr(t(res.status === 429 ? "otpLimit" : "otpWrong"));
      await refreshUser(); // the effect above then opens the right home page
    } catch {
      setErr(t("otpFail"));
    } finally {
      setBusy(false);
    }
  };

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const { res } = await post("/api/me", { name, role });
      if (!res.ok) return setErr(t("otpFail"));
      await refreshUser();
    } catch {
      setErr(t("otpFail"));
    } finally {
      setBusy(false);
    }
  };

  // Stays on after a correct OTP until the next page opens.
  const overlay = (
    <BusyOverlay show={busy || !!user?.name} text={user ? undefined : t(step === "mobile" || resending ? "otpSending" : "otpChecking")} />
  );

  // Logged in but no name yet: this is the registration step.
  if (user && !user.name) {
    return (
      <div className="wrap">
        {overlay}
      <Brand tagline={t("tag")} />
        <div className="card">
          <h2>{t("regTitle")}</h2>
          <form onSubmit={saveName} {...fieldErrors}>
            <p className="hint">{t("regSub")}</p>
            <label>
              <span>{t("yourName")}</span>
              <input required minLength={2} maxLength={60} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <p className="hint">{t("mobile")}: {user.mobile}</p>
            {!user.isAdmin && (
              <>
                <p className="hint" style={{ marginBottom: 6 }}>{t("regRole")}</p>
                <div className="chips" style={{ marginBottom: 12 }}>
                  <button type="button" aria-pressed={role === "customer"} onClick={() => setRole("customer")}>{t("roleCustomer")}</button>
                  <button type="button" aria-pressed={role === "driver"} onClick={() => setRole("driver")}>{t("roleDriver")}</button>
                </div>
              </>
            )}
            {err && <p className="hint err">{err}</p>}
            <button className="btn" type="submit" disabled={busy || name.trim().length < 2}>{t("contBtn")}</button>
          </form>
        </div>
        <LoginExtras />
      </div>
    );
  }

  return (
    <div className="wrap">
      {overlay}
      <Brand tagline={t("tag")} />
      <div className="card">
        <h2>{t("loginTitle")}</h2>
        {step === "mobile" ? (
          <form onSubmit={send} {...fieldErrors}>
            <p className="hint">{t("loginSub")}</p>
            <label>
              <span>{t("mobile")}</span>
              <input type="tel" required inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}" maxLength={10} title={t("mobileTitle")} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))} />
            </label>
            {err && <p className="hint err">{err}</p>}
            <button className="btn" type="submit" disabled={busy}>{t("sendOtp")}</button>
          </form>
        ) : (
          <form onSubmit={verify} {...fieldErrors}>
            <p className="hint">{t("otpSentTo", { mobile })}</p>
            <label>
              <span>{t("otpLabel")}</span>
              <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </label>
            {err && <p className="hint err">{err}</p>}
            <button className="btn" type="submit" disabled={busy || code.length !== 6}>{t("verifyOtp")}</button>
            <button className="btn alt" type="button" disabled={busy} onClick={() => send()}>{t("otpResend")}</button>
            <button className="btn alt" type="button" onClick={() => { setStep("mobile"); setErr(""); }}>{t("otpChange")}</button>
          </form>
        )}
      </div>
      <LoginExtras />
    </div>
  );
}
