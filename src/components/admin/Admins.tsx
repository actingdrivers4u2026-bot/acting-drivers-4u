"use client";

import { useCallback, useEffect, useState } from "react";
import { DistrictSearch } from "../PlaceSearch";
import { AdminGuard, call } from "./common";

interface A { mobile: string; name: string; role: string; districts: string[]; can_view_docs: boolean; active: boolean }
const EMPTY: A = { mobile: "", name: "", role: "admin", districts: [], can_view_docs: true, active: true };
const ROLE: Record<string, string> = { super: "Super admin", admin: "Admin (all districts)", area: "Area admin" };

function View() {
  const [list, setList] = useState<A[]>([]);
  const [f, setF] = useState<A>(EMPTY);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const r = await call<{ admins: A[] }>("/api/admin/admins");
    if (r.ok) setList(r.data.admins);
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async (x: A) => {
    setMsg("");
    const r = await call<{ error?: string }>("/api/admin/admins", { mobile: x.mobile, name: x.name, role: x.role, districts: x.districts, canViewDocs: x.can_view_docs, active: x.active });
    setMsg(r.ok ? "Saved." : "Not saved: " + (r.data.error ?? r.status));
    if (r.ok) setF(EMPTY);
    load();
  };
  const toggle = (d: string) => setF({ ...f, districts: f.districts.includes(d) ? f.districts.filter((x) => x !== d) : [...f.districts, d] });

  return (
    <>
      <div className="card">
        <h2>Add or edit an admin</h2>
        <p className="hint">They log in with their mobile number and OTP like everyone else, and land on the admin dashboard.</p>
        <label><span>Mobile</span><input inputMode="numeric" maxLength={10} value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value.replace(/\D/g, "") })} /></label>
        <label><span>Name</span><input value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label><span>Role</span>
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="admin">Admin: all districts, cannot manage admins</option>
            <option value="area">Area admin: only chosen districts</option>
            <option value="super">Super admin: everything</option>
          </select></label>
        {f.role === "area" && (
          <>
            <DistrictSearch label="Add a district" value="" onChange={(d) => d && !f.districts.includes(d) && toggle(d)} />
            <div className="chips">
              {f.districts.map((d) => <button key={d} type="button" aria-pressed onClick={() => toggle(d)}>{d} ✕</button>)}
            </div>
          </>
        )}
        <label className="chk"><input type="checkbox" checked={f.can_view_docs} onChange={(e) => setF({ ...f, can_view_docs: e.target.checked })} /> Can open driver documents</label>
        <button className="btn" type="button" disabled={f.mobile.length !== 10 || f.name.trim().length < 2} onClick={() => save({ ...f, active: true })}>Save admin</button>
        {msg && <p className="hint">{msg}</p>}
      </div>
      <div className="card">
        <h2>Admins</h2>
        {list.map((a) => (
          <div key={a.mobile} style={{ marginBottom: 12 }}>
            <strong>{a.name}</strong> · {a.mobile}
            <p className="hint" style={{ margin: "2px 0 6px" }}>{ROLE[a.role] ?? a.role}{a.role === "area" ? ": " + a.districts.join(", ") : ""}{a.can_view_docs ? " · documents" : ""}{!a.active ? " · REMOVED" : ""}</p>
            <button className="btn alt" type="button" onClick={() => setF(a)}>Edit</button>
            {a.active && <button className="btn danger" type="button" onClick={() => save({ ...a, active: false })}>Remove access</button>}
          </div>
        ))}
      </div>
    </>
  );
}

export default function AdminAdmins() {
  return <AdminGuard superOnly>{() => <View />}</AdminGuard>;
}
