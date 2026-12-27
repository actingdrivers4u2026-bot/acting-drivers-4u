"use client";

import SupportEmail from "./SupportEmail";
import { useApp } from "./AppProvider";

/** Fills the lower part of the login, OTP and name pages: a small driving scene, how it works, and trust points. */
export default function LoginExtras() {
  const { tr, cfg } = useApp();
  const { t } = tr;
  const steps = [
    ["1", "lg1T", "lg1S"],
    ["2", "lg2T", "lg2S"],
    ["3", "lg3T", "lg3S"],
  ];
  return (
    <>
      <div className="scene" aria-hidden="true">
        <div className="sun" />
        <svg className="hills" viewBox="0 0 400 60" preserveAspectRatio="none">
          <path d="M0 60 L0 38 Q50 8 110 34 T230 30 T340 26 T400 36 L400 60Z" fill="#cfe5dc" />
          <path d="M0 60 L0 48 Q70 24 150 46 T300 44 T400 48 L400 60Z" fill="#a9d0c3" />
        </svg>
        <div className="road"><i /></div>
        <svg className="car" viewBox="0 0 64 32">
          <path d="M4 22 L8 13 Q10 9 15 9 L34 9 Q39 9 42 13 L47 18 L58 20 Q61 21 61 24 L61 26 L4 26Z" fill="#ffc928" stroke="#0f4c43" strokeWidth="2" strokeLinejoin="round" />
          <path d="M14 12 L33 12 L38 17 L11 17Z" fill="#dff3ee" />
          <circle cx="17" cy="26" r="5" fill="#1d2b28" /><circle cx="17" cy="26" r="2" fill="#9fb3ad" />
          <circle cx="48" cy="26" r="5" fill="#1d2b28" /><circle cx="48" cy="26" r="2" fill="#9fb3ad" />
        </svg>
      </div>

      <div className="card">
        <h2>{t("lgHowT")}</h2>
        {steps.map(([n, a, b]) => (
          <div className="step" key={n}>
            <i>{n}</i>
            <span><b>{t(a)}</b><br /><small>{t(b)}</small></span>
          </div>
        ))}
      </div>

      <div className="trust">
        <span>✅ {t("lgTrust1")}</span>
        <span>👩 {t("lgTrust2")}</span>
        <span>💰 {t("lgTrust3")}</span>
      </div>
      <p className="hint" style={{ textAlign: "center" }}>
        {t("lgHelp", { phone: cfg.business.phoneDisplay })}
      </p>
      <SupportEmail center />
    </>
  );
}
