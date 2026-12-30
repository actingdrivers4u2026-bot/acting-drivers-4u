"use client";

import { useEffect, useRef, useState } from "react";
import { searchNames, soundKey } from "@/lib/placeSearch";
import { useApp } from "./AppProvider";

interface Item { value: string; note?: string }
interface Props {
  label: string; value: string; onChange: (v: string) => void; name?: string; required?: boolean; disabled?: boolean;
  find: (q: string) => Promise<Item[]>;
  /** given = what is typed may be added when it is not in the list */
  add?: (text: string) => Promise<string | null>;
  placeholder?: string;
}

/**
 * On a phone the keyboard covers the lower half of the screen. While a search box is in use it is moved to the top,
 * so the results can be seen, and the bottom bar is put away.
 */
function useLift(open: boolean) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !window.matchMedia("(max-width: 767px)").matches) return;
    // the room added under the page lets even the last box on it reach the top
    document.body.classList.add("searching");
    const lift = () => box.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    // again once the keyboard has finished opening
    const timers = [setTimeout(lift, 50), setTimeout(lift, 400)];
    window.visualViewport?.addEventListener("resize", lift);
    return () => {
      timers.forEach(clearTimeout);
      window.visualViewport?.removeEventListener("resize", lift);
      // a moment later, so the page does not move under the finger that just tapped something else
      setTimeout(() => {
        if (!document.activeElement?.closest(".psearch")) document.body.classList.remove("searching");
      }, 250);
    };
  }, [open]);
  return box;
}

/**
 * After a choice: leave the box, which closes the keyboard. Done a moment later, when the chosen value is on the input;
 * done at once, the form would still see the old empty box and say "required".
 */
function settle(input: HTMLInputElement | null) {
  if (!input) return;
  setTimeout(() => {
    input.setCustomValidity("");
    input.closest("label")?.removeAttribute("data-err");
    input.blur();
  }, 0);
}

/** The ✕ inside a filled box. */
function Clear({ label, onClear }: { label: string; onClear: () => void }) {
  // the box keeps its focus (and the keyboard stays) when the ✕ is pressed
  return <button type="button" className="pclear" aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={onClear}>✕</button>;
}

/** A type-to-search box. The chosen value (never half-typed text) is what a form receives under `name`. */
function SearchBox({ label, value, onChange, name, required, disabled, find, add, placeholder }: Props) {
  const { tr } = useApp();
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setText(value), [value]);
  const box = useLift(open && !disabled);
  useEffect(() => {
    if (!open) return setLoading(false);
    let live = true;
    setLoading(true);
    const id = setTimeout(() => void find(text === value ? "" : text).then((x) => live && setItems(x)).finally(() => live && setLoading(false)), 150);
    return () => { live = false; clearTimeout(id); };
  }, [open, text, value, find]);
  // the form cannot be sent with text that was typed but not picked
  useEffect(() => {
    input.current?.setCustomValidity(text && text !== value ? tr.t("placePick") : "");
  }, [text, value, tr]);

  // leaving the box after a choice closes the keyboard
  const pick = (v: string) => { settle(input.current); setText(v); onChange(v); setOpen(false); setFailed(false); };
  // empty the box and put the cursor in it, ready for another search
  const clear = () => { input.current?.closest("label")?.removeAttribute("data-err"); setText(""); onChange(""); setFailed(false); setOpen(true); input.current?.focus(); };
  const typed = text.replace(/\s+/g, " ").trim();
  const canAdd = !!add && typed.length >= 2 && !items.some((i) => soundKey(i.value) === soundKey(typed));

  return (
    <div ref={box} className="psearch" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <label>
        <span>{label}</span>
        <em className="pfield">
        <input ref={input} data-msg={tr.t("placePick")} type="text" autoComplete="off" role="combobox" aria-expanded={open} required={required} disabled={disabled} value={text} placeholder={placeholder ?? tr.t("placeType")}
          onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setOpen(true); if (value) onChange(""); }} />
        {loading && <i className="pwait" role="status" aria-label={tr.t("loading")} />}
        {!loading && !disabled && text && <Clear label={tr.t("placeClear")} onClear={clear} />}
        </em>
      </label>
      {name && <input type="hidden" name={name} value={value} />}
      {open && !disabled && (
        <ul role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {items.map((i) => (
            <li key={i.value}>
              <button type="button" onClick={() => pick(i.value)}>{i.value}{i.note && <small>{i.note}</small>}</button>
            </li>
          ))}
          {canAdd && (
            <li>
              <button type="button" className="add" onClick={async () => { const v = await add!(typed); if (v) pick(v); else setFailed(true); }}>{tr.t("placeAdd", { x: typed })}</button>
            </li>
          )}
          {!items.length && !canAdd && !loading && <li className="none">{tr.t("placeNone")}</li>}
        </ul>
      )}
      {failed && <p className="hint err">{tr.t("placeFailed")}</p>}
    </div>
  );
}

let districtList: Promise<(Item & { key: string })[]> | null = null;
const loadDistricts = () =>
  (districtList ??= fetch("/api/places")
    .then((r) => r.json())
    .then((d: { states: Record<string, string[]> }) => Object.entries(d.states).flatMap(([s, list]) => list.map((x) => ({ value: x, note: s, key: `${x} ${s}` }))))
    .catch(() => { districtList = null; return []; }));
/** District or state name both work. */
const findDistrict = async (q: string) => searchNames(await loadDistricts(), q, (x) => x.key, 30);
/** Called after the super admin changes the list. */
export const reloadDistricts = () => { districtList = null; };

export function DistrictSearch(p: { label: string; value: string; onChange: (v: string) => void; name?: string; required?: boolean; placeholder?: string }) {
  return <SearchBox {...p} find={findDistrict} />;
}

export function AreaSearch({ district, canAdd = true, ...p }: { district: string; label: string; value: string; onChange: (v: string) => void; name?: string; required?: boolean; canAdd?: boolean }) {
  const { tr } = useApp();
  const [find, setFind] = useState<(q: string) => Promise<Item[]>>(() => async () => []);
  useEffect(() => {
    setFind(() => async (q: string) => {
      if (!district) return [];
      const r = await fetch(`/api/places?district=${encodeURIComponent(district)}&q=${encodeURIComponent(q)}`).catch(() => null);
      const d = r?.ok ? ((await r.json()) as { areas: string[] }) : null;
      return (d?.areas ?? []).map((value) => ({ value }));
    });
  }, [district]);
  const add = async (name: string) => {
    const r = await fetch("/api/places", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ district, name }) }).catch(() => null);
    return r?.ok ? ((await r.json()) as { name: string }).name : null;
  };
  return <SearchBox {...p} disabled={!district} placeholder={district ? undefined : tr.t("placeDistrictFirst")} find={find} add={canAdd ? add : undefined} />;
}

interface Found { area: string; district: string }
const label = (p: Found) => (p.area === p.district ? p.area : `${p.area}, ${p.district}`);

/**
 * Pickup or drop: one box. A door number or street may be typed first, then a comma and the area: the part after the last
 * comma is searched, and picking a place replaces only that part.
 * Pickup (`onPlace` given) must contain a place from a switched-on district; drop takes any text.
 */
export function LocationInput({ label: title, value, onChange, onPlace, area }: { label: string; value: string; onChange: (v: string) => void; onPlace?: (p: Found) => void; area?: string }) {
  const { tr } = useApp();
  const pickup = !!onPlace;
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Found[]>([]);
  const [addTo, setAddTo] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const box = useLift(open);
  // "..., Porur, Chennai": once picked, there is nothing more to search
  const picked = !!area && value.toLowerCase().includes(area.toLowerCase());
  const head = value.includes(",") ? value.slice(0, value.lastIndexOf(",") + 1) + " " : "";
  const typed = value.slice(value.lastIndexOf(",") + 1).trim();

  useEffect(() => {
    input.current?.setCustomValidity(pickup && value && !picked ? tr.t("placePick") : "");
  }, [pickup, value, picked, tr]);
  useEffect(() => {
    if (!open || typed.length < 2 || (pickup && picked)) {
      setLoading(false);
      return setItems([]);
    }
    let live = true;
    setLoading(true);
    const id = setTimeout(() => {
      fetch(`/api/places?${pickup ? "pickup" : "drop"}=1&q=${encodeURIComponent(typed)}`)
        .then((r) => (r.ok ? r.json() : { places: [], addTo: [] }))
        .then((d: { places: Found[]; addTo?: string[] }) => { if (live) { setItems(d.places); setAddTo(d.addTo ?? []); } })
        .catch(() => undefined)
        .finally(() => { if (live) setLoading(false); });
    }, 250);
    return () => { live = false; clearTimeout(id); };
  }, [open, typed, pickup, picked]);

  const pick = (p: Found) => {
    settle(input.current);
    onChange(head + label(p));
    onPlace?.(p);
    setOpen(false);
    setFailed(false);
  };
  const clear = () => {
    input.current?.closest("label")?.removeAttribute("data-err");
    onChange("");
    onPlace?.({ area: "", district: "" });
    setFailed(false);
    setOpen(true);
    input.current?.focus();
  };
  const add = async (district: string) => {
    const r = await fetch("/api/places", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ district, name: typed }) }).catch(() => null);
    if (r?.ok) pick({ area: ((await r.json()) as { name: string }).name, district });
    else setFailed(true);
  };
  const searching = open && typed.length >= 2 && !(pickup && picked);
  const canAdd = searching && pickup && !items.some((i) => soundKey(i.area) === soundKey(typed));

  return (
    <div ref={box} className="psearch" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <label>
        <span>{title}</span>
        <em className="pfield">
        <input ref={input} data-msg={tr.t("placePick")} required autoComplete="off" maxLength={200} value={value} placeholder={tr.t("placeType")} onFocus={() => setOpen(true)} onChange={(e) => { setOpen(true); onChange(e.target.value); }} />
        {loading && <i className="pwait" role="status" aria-label={tr.t("loading")} />}
        {!loading && value && <Clear label={tr.t("placeClear")} onClear={clear} />}
        </em>
      </label>
      {searching && (items.length > 0 || (canAdd && addTo.length > 0)) && (
        <ul role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {items.map((i) => (
            <li key={label(i)}><button type="button" onClick={() => pick(i)}>{i.area}{i.area !== i.district && <small>{i.district}</small>}</button></li>
          ))}
          {canAdd && addTo.map((d) => (
            <li key={d}><button type="button" className="add" onClick={() => add(d)}>{tr.t("placeAdd", { x: typed })}<small>{d}</small></button></li>
          ))}
        </ul>
      )}
      {pickup && value && !picked && <p className="hint">{tr.t("pickupHint")}</p>}
      {failed && <p className="hint err">{tr.t("placeFailed")}</p>}
    </div>
  );
}
