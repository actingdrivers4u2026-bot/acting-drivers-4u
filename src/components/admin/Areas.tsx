"use client";

import { useEffect, useState } from "react";
import { areaLines, type Area } from "@/lib/areas";
import { DistrictSearch } from "../PlaceSearch";
import { call } from "./common";

/** Extra areas of one district: hand-checked ones with a map position, and those people added themselves. */
export default function Areas() {
  const [all, setAll] = useState<Area[] | null>(null);
  const [district, setDistrict] = useState("Chennai");
  const [added, setAdded] = useState<string[] | null>(null);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    call<{ areas: Area[] }>("/api/admin/config").then((r) => r.ok && setAll(r.data.areas));
  }, []);
  useEffect(() => {
    setAdded(null);
    setMsg("");
    if (!district) return;
    let live = true;
    call<{ added: string[] }>("/api/admin/config?district=" + encodeURIComponent(district)).then((r) => live && r.ok && setAdded(r.data.added));
    return () => { live = false; };
  }, [district]);
  useEffect(() => {
    if (!all || !added) return setText("");
    setText([areaLines(all, district), ...added].filter(Boolean).join("\n"));
  }, [all, added, district]);

  const save = async () => {
    const r = await call<{ error?: string; areas?: Area[] }>("/api/admin/config", { areas: { district, text } });
    if (r.ok && r.data.areas) { setAll(r.data.areas); setAdded([]); }
    setMsg(r.ok ? "Saved. It shows to everyone within about a minute." : "Not saved. Each line must be a name, or: Name, latitude, longitude (no repeated names).");
  };
  return (
    <div className="card">
      <h2>Areas</h2>
      <p className="hint">All post office areas of India are already in the search. Here you add more, correct a map position, or remove what people added. One per line: Name, or Name, latitude, longitude (in Google Maps, press and hold on the place to copy the two numbers).</p>
      <DistrictSearch label="District" value={district} onChange={setDistrict} />
      <textarea rows={14} value={text} disabled={!all || !added} placeholder="Porur, 13.0325, 80.1583" onChange={(e) => setText(e.target.value)} />
      <button className="btn" type="button" disabled={!all || !added} onClick={save}>Save areas</button>
      {msg && <p className="hint">{msg}</p>}
    </div>
  );
}
