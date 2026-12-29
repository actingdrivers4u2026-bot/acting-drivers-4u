"use client";

import { useEffect, useState } from "react";

const STEPS = [1, 1.5, 2, 3, 4, 6];

/** A driver document or photo: tap it to see it full screen and zoom in far enough to read the numbers. */
export default function DocPhoto({ src, label }: { src: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const zoom = STEPS[step];
  const show = () => { setStep(0); setOpen(true); };
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden"; // only the picture scrolls
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <button type="button" className="docbtn" onClick={show} aria-label={`Open ${label}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="docimg" alt={label} src={src} />
        <span>🔍 Tap to zoom</span>
      </button>
      {open && (
        <div className="zoom" role="dialog" aria-modal="true" aria-label={label}>
          <div className="zbar">
            <b>{label}</b>
            <button type="button" aria-label="Zoom out" disabled={step === 0} onClick={() => setStep(step - 1)}>−</button>
            <span>{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Zoom in" disabled={step === STEPS.length - 1} onClick={() => setStep(step + 1)}>+</button>
            <button type="button" aria-label="Close" onClick={() => setOpen(false)}>✕</button>
          </div>
          {/* zoomed in, the picture is larger than the screen: drag or scroll to move around it */}
          <div className="zview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt={label} src={src} style={zoom === 1 ? undefined : { maxWidth: "none", maxHeight: "none", width: `${zoom * 100}%` }} onClick={() => setStep(step === 0 ? 2 : 0)} />
          </div>
        </div>
      )}
    </>
  );
}
