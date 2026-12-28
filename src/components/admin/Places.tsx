"use client";

import { useEffect, useState } from "react";
import STATES from "@/data/geo/states.json";
import { activeDistricts, stateMap } from "@/lib/states";
import { reloadDistricts } from "../PlaceSearch";
import { call } from "./common";

interface Saved { districts: string[]; statesOff: string[]; statesAdded: string[]; districtStates: Record<string, string> }
const BUILT_IN = STATES as Record<string, string[]>;

/** Which states and districts customers and drivers can choose, and new ones that are not in the list. */
export default function Places() {
  const [d, setD] = useState<Saved | null>(null);
  const [state, setState] = useState("Tamil Nadu");
  const [newState, setNewState] = useState("");
  const [newName, setNewName] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { call<Saved>("/api/admin/config").then((r) => r.ok && setD(r.data)); }, []);
  if (!d) return <div className="card"><p className="hint">Loading…</p></div>;

  const stateOf = stateMap(BUILT_IN, d.districtStates);
  const states = [...new Set([...Object.keys(BUILT_IN), ...d.statesAdded, ...Object.values(d.districtStates)])];
  const districtsOf = (s: string) => [...(BUILT_IN[s] ?? []), ...Object.keys(d.districtStates).filter((x) => d.districtStates[x] === s && !(BUILT_IN[s] ?? []).includes(x))];
  const usable = activeDistricts(d.districts, d.statesOff, stateOf);
  const isOn = (s: string) => usable.some((x) => stateOf.get(x) === s);
  const list = districtsOf(state);
  const change = (p: Partial<Saved>) => { setMsg(""); setD({ ...d, ...p }); };

  const toggleState = (s: string) => {
    setState(s);
    if (isOn(s)) return change({ statesOff: [...d.statesOff, s] });
    // switching a state on brings back its chosen districts, or all of them if none was chosen
    const mine = districtsOf(s);
    change({ statesOff: d.statesOff.filter((x) => x !== s), districts: mine.some((x) => d.districts.includes(x)) ? d.districts : [...d.districts, ...mine] });
  };
  const toggle = (name: string) => change(d.districts.includes(name) && !d.statesOff.includes(state)
    ? { districts: d.districts.filter((x) => x !== name) }
    // picking a district in a switched-off state switches the state on with that district only
    : d.statesOff.includes(state)
      ? { statesOff: d.statesOff.filter((x) => x !== state), districts: [...d.districts.filter((x) => !list.includes(x)), name] }
      : { districts: [...d.districts, name] });
  const all = (yes: boolean) => change(yes
    ? { districts: [...new Set([...d.districts, ...list])], statesOff: d.statesOff.filter((x) => x !== state) }
    : { districts: d.districts.filter((x) => !list.includes(x)) });

  const save = async () => {
    const r = await call<{ error?: string }>("/api/admin/config", { districts: d.districts, statesOff: d.statesOff });
    if (r.ok) reloadDistricts();
    setMsg(r.ok ? "Saved. It shows to everyone within a few minutes." : "Not saved. At least one district must stay on.");
  };
  const add = async (body: { newState?: string; newDistrict?: { state: string; name: string } }) => {
    const r = await call<Saved & { error?: string }>("/api/admin/config", body);
    if (!r.ok) return setMsg("Not added. Use English letters, and a name that is not already in the list.");
    // keeps the on/off choices that are not saved yet
    const added = r.data.districts?.filter((x) => !d.districts.includes(x) && x === body.newDistrict?.name.trim()) ?? [];
    setD({ ...d, statesAdded: r.data.statesAdded ?? d.statesAdded, districtStates: r.data.districtStates ?? d.districtStates, districts: [...d.districts, ...added] });
    setState(body.newState?.trim() ?? body.newDistrict!.state);
    setNewState("");
    setNewName("");
    reloadDistricts();
    setMsg("Added.");
  };

  return (
    <>
      <div className="card">
        <h2>States</h2>
        <p className="hint">Tap a state to switch it on or off. {states.filter(isOn).length} on.</p>
        <div className="chips">
          {states.map((s) => <button key={s} type="button" aria-pressed={isOn(s)} onClick={() => toggleState(s)}>{s}</button>)}
        </div>
        <label><span>New state</span><input value={newState} maxLength={60} onChange={(e) => setNewState(e.target.value)} /></label>
        <button className="btn alt" type="button" disabled={newState.trim().length < 2} onClick={() => add({ newState })}>Add state</button>
      </div>
      <div className="card">
        <h2>Districts</h2>
        <p className="hint">{usable.length} districts are on. Switching off does not delete old bookings.</p>
        <label><span>State</span>
          <select value={state} onChange={(e) => setState(e.target.value)}>
            {states.map((s) => <option key={s} value={s}>{s}{isOn(s) ? " ✓" : ""}</option>)}
          </select></label>
        <div className="two">
          <button className="btn alt" type="button" onClick={() => all(true)}>All on</button>
          <button className="btn alt" type="button" onClick={() => all(false)}>All off</button>
        </div>
        <div className="chips">
          {list.map((x) => <button key={x} type="button" aria-pressed={usable.includes(x)} onClick={() => toggle(x)}>{x}</button>)}
        </div>
        {!list.length && <p className="hint">No districts yet. Add one below.</p>}
        <label><span>New district in {state}</span><input value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} /></label>
        <button className="btn alt" type="button" disabled={newName.trim().length < 2} onClick={() => add({ newDistrict: { state, name: newName } })}>Add district</button>
      </div>
      <button className="btn" type="button" onClick={save}>Save states and districts</button>
      {msg && <p className="hint">{msg}</p>}
    </>
  );
}
