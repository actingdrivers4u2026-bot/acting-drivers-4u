"use client";

import { useEffect, useState } from "react";
import type { CarMake } from "@/lib/cars";
import { MakeBadge } from "../CarPicker";
import { PageLoader } from "../Loader";
import { call } from "./common";

/** Shrinks a logo to fit 96x96 px, so the whole list stays light to load. */
async function smallLogo(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 96 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  c.getContext("2d")!.drawImage(bmp, (96 - bmp.width * k) / 2, (96 - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
  return c.toDataURL("image/png");
}

/** Car companies and their models, as offered on the booking form. Every change is saved at once. */
export default function Cars() {
  const [list, setList] = useState<CarMake[] | null>(null);
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [company, setCompany] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    call<{ cars: CarMake[] }>("/api/admin/config").then((r) => r.ok && setList(r.data.cars));
  }, []);
  if (!list) return <PageLoader />;

  const current = list.find((c) => c.make === make);
  const save = async (next: CarMake[]) => {
    setMsg("");
    const r = await call<{ error?: string }>("/api/admin/config", { cars: next });
    if (r.ok) setList(next);
    setMsg(r.ok ? "Saved. Customers see it within about a minute." : "Not saved. Use letters and numbers only, and do not repeat a name.");
    return r.ok;
  };
  const setModels = (models: string[]) => save(list.map((c) => (c.make === make ? { ...c, models } : c)));

  return (
    <>
      <div className="card">
        <h2>Add a car company</h2>
        <label><span>Company name</span><input value={company} maxLength={30} onChange={(e) => setCompany(e.target.value)} /></label>
        <button className="btn" type="button" disabled={!company.trim()} onClick={async () => { const name = company.trim(); if (await save([...list, { make: name, models: [] }])) { setMake(name); setCompany(""); } }}>Add company</button>
      </div>
      <div className="card">
        <h2>Models</h2>
        <label>
          <span>Car company</span>
          <select value={make} onChange={(e) => setMake(e.target.value)}>
            <option value="">Choose</option>
            {list.map((c) => <option key={c.make} value={c.make}>{c.make} ({c.models.length})</option>)}
          </select>
        </label>
        {current && (
          <>
            <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
              <MakeBadge car={current} />
              <label style={{ flex: 1, margin: 0 }}>
                <span>Company logo (optional)</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    const logo = await smallLogo(file);
                    await save(list.map((c) => (c.make === make ? { ...c, logo } : c)));
                  } catch {
                    setMsg("Could not read that picture.");
                  }
                }} />
              </label>
            </div>
            <div className="chips" style={{ marginBottom: 12 }}>
              {current.models.map((m) => (
                <button key={m} type="button" aria-label={"Remove " + m} onClick={() => confirm(`Remove ${m}?`) && setModels(current.models.filter((x) => x !== m))}>{m} ✕</button>
              ))}
            </div>
            <label><span>New model</span><input value={model} maxLength={30} onChange={(e) => setModel(e.target.value)} /></label>
            <button className="btn" type="button" disabled={!model.trim()} onClick={async () => { if (await setModels([...current.models, model.trim()])) setModel(""); }}>Add model</button>
            <button className="btn alt" type="button" onClick={async () => { if (confirm(`Remove ${make} and all its models?`) && (await save(list.filter((c) => c.make !== make)))) setMake(""); }}>Remove this company</button>
          </>
        )}
      </div>
      {msg && <p className="hint">{msg}</p>}
    </>
  );
}
