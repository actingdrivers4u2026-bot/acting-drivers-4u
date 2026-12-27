"use client";

import { useEffect, useState } from "react";
import { areaLines, type Area } from "@/lib/areas";
import { useApp } from "../AppProvider";
import { call } from "./common";

/** Areas and their map positions, one district at a time. */
export default function Areas() {
  const { districts } = useApp();
  const [all, setAll] = useState<Area[] | null>(null);
  const [district, setDistrict] = useState("Chennai");
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    call<{ areas: Area[] }>("/api/admin/config").then((r) => r.ok && setAll(r.data.areas));
  }, []);
  useEffect(() => {
    if (all) setText(areaLines(all, district));
    setMsg("");
  }, [all, district]);

  const save = async () => {
    const r = await call<{ error?: string; areas?: Area[] }>("/api/admin/config", { areas: { district, text } });
    if (r.ok && r.data.areas) setAll(r.data.areas);
    setMsg(r.ok ? "Saved. It shows to everyone within about a minute." : "Not saved. Each line must be: Name, latitude, longitude (no repeated names).");
  };
  return (
    <div className="card">
      <h2>Areas</h2>
      <p className="hint">Used to show the nearest drivers first. One area per line: Name, latitude, longitude. In Google Maps, press and hold on the place to copy its two numbers.</p>
      <label><span>District</span>
        <select value={district} onChange={(e) => setDistrict(e.target.value)}>
          {districts.map((d) => <option key={d} value={d}>{d} ({all?.filter((a) => a.district === d).length ?? 0})</option>)}
        </select></label>
      <textarea rows={14} value={text} disabled={!all} placeholder="Porur, 13.0325, 80.1583" onChange={(e) => setText(e.target.value)} />
      <button className="btn" type="button" disabled={!all} onClick={save}>Save areas</button>
      {msg && <p className="hint">{msg}</p>}
    </div>
  );
}
