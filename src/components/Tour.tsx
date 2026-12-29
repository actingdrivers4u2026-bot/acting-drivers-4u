"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "./AppProvider";

export const TOUR_KEY = "tour_seen";

/** The element each step points at; null is a message in the middle of the screen. */
const STEPS: (string | null)[] = [null, ".hero .btn", ".tiles", '.tabs a[href="/bookings"]', '.tabs a[href="/package"]', '.tabs a[href="/profile"]'];

interface Box { top: number; left: number; width: number; height: number }

/** A short walk through the home screen, shown once to a new customer. */
export default function Tour() {
  const { tr, user, lang, langs, langNames, setLang } = useApp();
  const { t } = tr;
  const [step, setStep] = useState(-1);
  const [box, setBox] = useState<Box | null>(null);
  const next = useRef<HTMLButtonElement>(null);
  const customer = user !== undefined && !user?.isAdmin && !user?.isDriver && !user?.driverStatus;

  useEffect(() => {
    if (!customer) return;
    try {
      if (localStorage.getItem(TOUR_KEY)) return;
    } catch {
      return; // without storage it would come back on every visit
    }
    // let the page finish appearing before measuring it
    const id = setTimeout(() => setStep(0), 500);
    return () => clearTimeout(id);
  }, [customer]);

  const close = useCallback(() => {
    setStep(-1);
    try {
      localStorage.setItem(TOUR_KEY, "1");
    } catch {
      /* ignore */
    }
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (step < 0) return;
    const sel = STEPS[step];
    const el = sel ? document.querySelector(sel) : null;
    // the bottom tabs are always on screen; anything else is brought to the middle
    if (el && !el.closest(".tabs")) el.scrollIntoView({ block: "center" });
    const measure = () => {
      const r = el?.getBoundingClientRect();
      setBox(r ? { top: r.top - 6, left: r.left - 6, width: r.width + 12, height: r.height + 12 } : null);
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    next.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [step]);

  if (step < 0 || !customer) return null;
  const last = step === STEPS.length - 1;
  // the card goes on the side of the highlighted part that has more room
  const below = !!box && box.top + box.height / 2 < window.innerHeight / 2;
  const place = !box ? { top: "50%", transform: "translateY(-50%)" } : below ? { top: box.top + box.height + 12 } : { bottom: window.innerHeight - box.top + 12 };

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={t(`tourT${step + 1}`)} onKeyDown={(e) => e.key === "Escape" && close()}>
      {box ? <div className="spot" style={box} /> : <div className="dim" />}
      <div className="tcard" style={place}>
        <b>{t(`tourT${step + 1}`)}</b>
        <p>{t(`tourB${step + 1}`)}</p>
        {/* the tour covers the language button, so the first step offers the choice itself */}
        {step === 0 && langs.length > 1 && (
          <div className="chips">
            {langs.map((l) => (
              <button key={l} type="button" lang={l} aria-pressed={l === lang} onClick={() => setLang(l)}>{langNames[l]}</button>
            ))}
          </div>
        )}
        <div className="dots" aria-hidden="true">
          {STEPS.map((_, i) => <i key={i} className={i === step ? "on" : undefined} />)}
        </div>
        <div className="row">
          {!last && <button type="button" className="lnk" onClick={close}>{t("tourSkip")}</button>}
          <button ref={next} type="button" className="btn" onClick={() => (last ? close() : setStep(step + 1))}>
            {t(last ? "tourDone" : "tourNext")}
          </button>
        </div>
      </div>
    </div>
  );
}
