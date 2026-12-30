"use client";

import { useState } from "react";
import type { CarMake } from "@/lib/cars";
import { useApp } from "./AppProvider";

/** The company's logo if the admin uploaded one, else its first letter on a colour of its own. */
export function MakeBadge({ car }: { car: { make: string; logo?: string } }) {
  if (car.logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="mk" src={car.logo} alt="" />;
  }
  const hue = [...car.make].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
  return <i className="mk" aria-hidden="true" style={{ background: `hsl(${hue} 55% 38%)` }}>{car.make[0]}</i>;
}

/** Car choice in a bottom sheet: first the company, then the model. `value` is "Company Model" or any typed name. */
export default function CarPicker({ value, onChange, optional }: { value: string; onChange: (car: string) => void; optional?: boolean }) {
  const { cars, tr } = useApp();
  const { t } = tr;
  const [open, setOpen] = useState(false);
  const [company, setCompany] = useState<CarMake | null>(null);
  const [text, setText] = useState("");
  const chosen = cars.find((c) => value.startsWith(c.make + " "));

  const show = () => {
    setCompany(chosen ?? null);
    setText("");
    setOpen(true);
  };
  const pick = (car: string) => {
    onChange(car);
    setOpen(false);
    document.querySelector(".carfield")?.removeAttribute("data-err");
  };
  const q = text.trim().toLowerCase();

  return (
    <>
      <label className="carfield">
        <span>{t("model")}</span>
        <button type="button" className="carbtn" onClick={show}>
          {value ? <MakeBadge car={chosen ?? { make: value }} /> : <i className="mk none" aria-hidden="true">🚗</i>}
          <span>
            {chosen ? <><small>{chosen.make}</small><b>{value.slice(chosen.make.length + 1)}</b></> : <b>{value || t("carChoose")}</b>}
          </span>
          <em aria-hidden="true">›</em>
        </button>
        {/* lets the form's own "required" check cover the choice */}
        <input className="ghost" tabIndex={-1} aria-hidden="true" required={!optional} value={value} onChange={() => undefined} />
      </label>

      {open && (
        <div className="modal" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={t("carChoose")} onClick={(e) => e.stopPropagation()}>
            <div className="shead">
              {company && <button type="button" aria-label="Back" onClick={() => { setCompany(null); setText(""); }}>←</button>}
              <h2>{company ? company.make : t("carMake")}</h2>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)}>✕</button>
            </div>
            <input className="search" type="search" placeholder={t("carSearch")} value={text} maxLength={50} onChange={(e) => setText(e.target.value)} />
            {!company ? (
              <div className="makes">
                {cars.filter((c) => c.make.toLowerCase().includes(q)).map((c) => (
                  <button key={c.make} type="button" onClick={() => { setCompany(c); setText(""); }}>
                    <MakeBadge car={c} />
                    <span>{c.make}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="models">
                {company.models.filter((m) => m.toLowerCase().includes(q)).map((m) => (
                  <button key={m} type="button" aria-pressed={value === `${company.make} ${m}`} onClick={() => pick(`${company.make} ${m}`)}>{m}</button>
                ))}
              </div>
            )}
            {/* not on the list: use what was typed */}
            {q.length >= 2 && (
              <button type="button" className="btn alt" onClick={() => pick((company ? `${company.make} ` : "") + text.trim())}>
                {t("carUse", { name: (company ? `${company.make} ` : "") + text.trim() })}
              </button>
            )}
            <p className="hint">{t("carNotListed")}</p>
          </div>
        </div>
      )}
    </>
  );
}
