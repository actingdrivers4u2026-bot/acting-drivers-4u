"use client";

import { useEffect, useState } from "react";
import { AdminGuard, call } from "./common";
import Cars from "./Cars";
import Areas from "./Areas";
import Places from "./Places";
import { PageLoader } from "@/components/Loader";

type Str = Record<string, string>;
const hourLabel = (h: string) => { const n = Number(h); return n === 0 ? "12 AM" : n < 12 ? `${n} AM` : n === 12 ? "12 PM" : `${n - 12} PM`; };

function Field({ label, hint, value, onChange }: { label: string; hint?: string; value: string; onChange: (v: string) => void }) {
  return (
    <label>
      <span>{label}</span>
      <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ""))} />
      {hint && <small className="hint">{hint}</small>}
    </label>
  );
}

/** A time span kept in hours, picked from a list. A value saved earlier that is not in the list stays selectable. */
function Duration({ label, value, onChange, anyTime, min = 0 }: { label: string; value: string; onChange: (v: string) => void; anyTime?: boolean; min?: number }) {
  return (
    <label><span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {[...new Set([0, 0.5, 1, 1.5, 2, 3, 4, 6, 12, 24, Number(value)])].filter((h) => h >= min).sort((x, y) => x - y).map((h) => (
          <option key={h} value={String(h)}>{h < 1 ? `${Math.round(h * 60)} minutes` : h === 1 ? "1 hour" : `${h} hours`}</option>
        ))}
        {anyTime && <option value="-1">Any time</option>}
      </select></label>
  );
}

function Rates() {
  const [raw, setRaw] = useState<any>(null);
  const [f, setF] = useState<Str>({});
  // the message stays under the card that was saved
  const [msg, setMsg] = useState<{ card: string; text: string } | null>(null);
  // what is stored now: saving one card must not take along unsaved typing from another
  const [stored, setStored] = useState<Str>({});
  // how many hourly slabs are on screen, and how many are saved
  const [slabCount, setSlabCount] = useState({ shown: 0, saved: 0 });
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    call<{ pricing: any }>("/api/admin/config").then((r) => {
      if (!r.ok) return;
      const p = r.data.pricing;
      setRaw(p);
      const o: Str = {
        minHours: p.hourly.minHours, dayPrice: p.fullDay.price, dayHours: p.fullDay.hours, dayExtra: p.fullDay.extraHourRate,
        hillPrice: p.hillStation.price, hillHours: p.hillStation.hours, hillExtra: p.hillStation.extraHourRate,
        night: p.night.perHour, nightFrom: p.night.startHour, nightTo: p.night.endHour, fare: p.returnFare.perHour,
        step: p.billing.stepMinutes, grace: p.billing.graceMinutes ?? 15, share: p.returnFare.hoursPct ?? 100, lead: p.leadHours, cancelHours: p.cancel.freeBeforeHours, cancelFee: p.cancel.fee, early: p.trip?.startEarlyHours ?? 1, contact: p.trip?.contactHours ?? 1,
      };
      p.slabs.forEach((s: any, i: number) => { o[`s${i}h`] = s.upToHours; o[`s${i}r`] = s.rate; });
      const form = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]));
      setF(form);
      setStored(form);
      setSlabCount({ shown: p.slabs.length, saved: p.slabs.length });
    });
  }, []);
  if (!raw) return <PageLoader />;

  const save = async (card: string, keys: string[]) => {
    setMsg(null);
    const next = { ...stored, ...Object.fromEntries(keys.map((k) => [k, f[k]])) };
    const n = (k: string) => (next[k] === "" || next[k] === undefined ? NaN : Number(next[k]));
    const count = card === "hourly" ? slabCount.shown : slabCount.saved;
    const slabs = Array.from({ length: count }, (_, i) => ({ upToHours: n(`s${i}h`), rate: n(`s${i}r`) }));
    const pricing = {
      hourly: { minHours: n("minHours") }, slabs,
      fullDay: { price: n("dayPrice"), hours: n("dayHours"), extraHourRate: n("dayExtra") },
      hillStation: { price: n("hillPrice"), hours: n("hillHours"), extraHourRate: n("hillExtra") },
      night: { perHour: n("night"), startHour: n("nightFrom"), endHour: n("nightTo") },
      returnFare: { perHour: n("fare"), hoursPct: n("share") }, billing: { stepMinutes: n("step"), graceMinutes: n("grace") }, leadHours: n("lead"),
      cancel: { freeBeforeHours: n("cancelHours"), fee: n("cancelFee") }, trip: { startEarlyHours: n("early"), contactHours: n("contact") },
    };
    const r = await call<{ error?: string }>("/api/admin/config", { pricing });
    if (r.ok) {
      setStored(next);
      setSlabCount((c) => ({ ...c, saved: count }));
    }
    setMsg({ card, text: r.ok ? "Saved. Customers see it within about a minute. Bookings already made keep their price." : "Not saved: " + (r.data.error ?? r.status) + ". Please check the numbers." });
  };
  const saveRow = (card: string, keys: string[]) => (
    <>
      <button className="btn" type="button" onClick={() => save(card, keys)}>Save</button>
      {msg?.card === card && <p className="hint" role="status">{msg.text}</p>}
    </>
  );

  return (
    <>
      <div className="card">
        <h2>Hourly trips</h2>
        <Field label="Minimum hours" value={f.minHours} onChange={set("minHours")} />
        {Array.from({ length: slabCount.shown }, (_, i) => (
          <div className="two" key={i}>
            <Field label={`Slab ${i + 1}: up to (hours)`} value={f[`s${i}h`]} onChange={set(`s${i}h`)} />
            <Field label="Rate per hour (₹)" value={f[`s${i}r`]} onChange={set(`s${i}r`)} />
          </div>
        ))}
        <p className="hint">Slabs must go up: for example up to 3 hours at ₹150, then up to 10 hours at ₹100. To charge the day price right after the last slab, make its hours × rate equal the price per day.</p>
        <div className="two">
          <button className="btn alt" type="button" disabled={slabCount.shown >= 4} onClick={() => setSlabCount((c) => ({ ...c, shown: c.shown + 1 }))}>Add slab</button>
          <button className="btn alt" type="button" disabled={slabCount.shown <= 1} onClick={() => setSlabCount((c) => ({ ...c, shown: c.shown - 1 }))}>Remove last slab</button>
        </div>
        {saveRow("hourly", ["minHours", ...Array.from({ length: slabCount.shown }, (_, i) => [`s${i}h`, `s${i}r`]).flat()])}
      </div>
      <div className="card">
        <h2>Day package (multi-day)</h2>
        <div className="two"><Field label="Price per day (₹)" value={f.dayPrice} onChange={set("dayPrice")} /><Field label="Hours included" value={f.dayHours} onChange={set("dayHours")} /></div>
        <Field label="Extra hour rate (₹)" value={f.dayExtra} onChange={set("dayExtra")} />
        {saveRow("day", ["dayPrice", "dayHours", "dayExtra"])}
      </div>
      <div className="card">
        <h2>Hill station</h2>
        <div className="two"><Field label="Price per day (₹)" value={f.hillPrice} onChange={set("hillPrice")} /><Field label="Hours included" value={f.hillHours} onChange={set("hillHours")} /></div>
        <Field label="Extra hour rate (₹)" value={f.hillExtra} onChange={set("hillExtra")} />
        {saveRow("hill", ["hillPrice", "hillHours", "hillExtra"])}
      </div>
      <div className="card">
        <h2>Night charge and return fare</h2>
        <Field label="Night charge per hour (₹)" value={f.night} onChange={set("night")} />
        <div className="two">
          <Field label="Night starts (hour, 0-23)" hint={f.nightFrom ? hourLabel(f.nightFrom) : ""} value={f.nightFrom} onChange={set("nightFrom")} />
          <Field label="Night ends (hour, 0-23)" hint={f.nightTo ? hourLabel(f.nightTo) : ""} value={f.nightTo} onChange={set("nightTo")} />
        </div>
        <Field label="Return ticket estimate per driving hour (₹)" value={f.fare} onChange={set("fare")} />
        <label><span>One way trip: the driver's return time charged</span>
          <select value={f.share} onChange={(e) => set("share")(e.target.value)}>
            <option value="100">Full (same as the driving time)</option><option value="50">Half</option><option value="0">None (ticket fare only)</option>
          </select></label>
        {saveRow("night", ["night", "nightFrom", "nightTo", "fare", "share"])}
      </div>
      <div className="card">
        <h2>Booking and cancel rules</h2>
        <Duration label="Customers can book this soon before the start time" value={f.lead} onChange={set("lead")} />
        <div className="two">
          <Field label="Free cancel until (hours before)" value={f.cancelHours} onChange={set("cancelHours")} />
          <Field label="Cancel fee after that (₹)" value={f.cancelFee} onChange={set("cancelFee")} />
        </div>
        <label><span>Final bill rounds up to</span>
          <select value={f.step} onChange={(e) => set("step")(e.target.value)}>
            <option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option>
          </select></label>
        <label><span>Free minutes before the next step is billed</span>
          <select value={f.grace} onChange={(e) => set("grace")(e.target.value)}>
            {[0, 5, 10, 15, 20, 30].map((m) => <option key={m} value={String(m)}>{m} minutes</option>)}
          </select></label>
        <Duration label="Driver can start the trip this early" anyTime value={f.early} onChange={set("early")} />
        <Duration label="Driver sees the customer's number this long before the trip" min={0.5} value={f.contact} onChange={set("contact")} />
        <p className="hint">If the driver can start the trip earlier than this, the number shows from that earlier time.</p>
        {saveRow("rules", ["lead", "cancelHours", "cancelFee", "step", "grace", "early", "contact"])}
      </div>
    </>
  );
}

function Commission() {
  const [f, setF] = useState<Str | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    call<{ commission: Record<string, number> }>("/api/admin/config").then((r) => r.ok && setF(Object.fromEntries(Object.entries(r.data.commission).map(([k, v]) => [k, String(v)]))));
  }, []);
  if (!f) return <PageLoader />;
  const set = (k: string) => (v: string) => setF({ ...f, [k]: v });
  const save = async () => {
    const n = (k: string) => (f[k] === "" ? NaN : Number(f[k]));
    const r = await call<{ error?: string }>("/api/admin/config", { commission: { pct: n("pct"), freeRides: n("freeRides"), maxTrips: n("maxTrips"), maxAmount: n("maxAmount") } });
    setMsg(r.ok ? "Saved. The percentage applies to trips finished from now on." : "Not saved: " + (r.data.error ?? r.status) + ". Please check the numbers.");
  };
  return (
    <div className="card">
      <h2>Driver commission</h2>
      <Field label="Commission (% of the bill, bus ticket not counted)" value={f.pct} onChange={set("pct")} />
      <Field label="Free rides for a new driver" value={f.freeRides} onChange={set("freeRides")} />
      <div className="two">
        <Field label="Stop new trips at (unpaid trips)" value={f.maxTrips} onChange={set("maxTrips")} />
        <Field label="Or at this amount (₹)" value={f.maxAmount} onChange={set("maxAmount")} />
      </div>
      <button className="btn" type="button" onClick={save}>Save commission</button>
      {msg && <p className="hint">{msg}</p>}
    </div>
  );
}

interface Item { key: string; english: string; base: string; value: string; custom: boolean }

interface Lang { code: string; name: string; enabled: boolean }

function Texts() {
  const [langList, setLangList] = useState<Lang[]>([]);
  const [lang, setLang] = useState("en");
  const [bulk, setBulk] = useState("");
  const [showBulk, setShowBulk] = useState(false);
  useEffect(() => { call<{ languages: Lang[] }>("/api/admin/languages").then((r) => r.ok && setLangList(r.data.languages)); }, []);
  const [items, setItems] = useState<Item[] | null>(null);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");

  const load = async (l: string) => {
    setItems(null);
    const r = await call<{ items: Item[] }>(`/api/admin/texts?lang=${l}`);
    setItems(r.ok ? r.data.items : []);
    setEdit({});
  };
  useEffect(() => { load(lang); }, [lang]);

  const send = async (key: string, value: string | null) => {
    setMsg("");
    const r = await call<{ error?: string }>("/api/admin/texts", { lang, key, value });
    if (!r.ok) return setMsg(r.data.error === "PLACEHOLDERS_CHANGED" ? "Keep the {words in curly brackets} exactly as they are. They fill in prices and names." : "Not saved: " + (r.data.error ?? r.status));
    setMsg("Saved. Customers see it within about a minute.");
    load(lang);
  };

  const importAll = async () => {
    let data: unknown;
    try { data = JSON.parse(bulk); } catch { return setMsg("That is not valid JSON."); }
    const r = await call<{ saved?: number; skippedCount?: number; error?: string }>("/api/admin/texts", { lang, bulk: data });
    if (!r.ok) return setMsg("Not imported: " + (r.data.error ?? r.status));
    setMsg(`Imported ${r.data.saved} texts. ${r.data.skippedCount ? r.data.skippedCount + " were skipped (unknown key, or the {brackets} did not match)." : ""}`);
    setBulk(""); setShowBulk(false); load(lang);
  };

  const shown = (items ?? []).filter((i) => !q.trim() || (i.key + " " + i.value + " " + i.english).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 40);
  return (
    <>
      <div className="card">
        <div className="chips">
          {langList.map((l) => (
            <button key={l.code} type="button" aria-pressed={lang === l.code} onClick={() => setLang(l.code)}>{l.name}{l.enabled ? "" : " (off)"}</button>
          ))}
        </div>
        <label style={{ marginTop: 10 }}><span>Search a text</span><input value={q} onChange={(e) => setQ(e.target.value)} /></label>
        {lang !== "en" && <p className="hint">Texts you leave empty are shown in English.</p>}
        <button className="btn alt" type="button" onClick={() => setShowBulk(!showBulk)}>Import many texts at once (JSON)</button>
        {showBulk && (
          <>
            <textarea rows={6} value={bulk} placeholder={'{ "loginTitle": "...", "sendOtp": "..." }'} onChange={(e) => setBulk(e.target.value)} />
            <button className="btn" type="button" disabled={!bulk.trim()} onClick={importAll}>Import into this language</button>
          </>
        )}
        <p className="hint">Words in {"{curly brackets}"} are filled in by the app (prices, names). Keep them as they are. Prices come from the Rates tab, so you do not type them here.</p>
      </div>
      {items === null && <PageLoader />}
      {shown.map((i) => {
        const cur = edit[i.key] ?? i.value;
        return (
          <div className="card" key={i.key}>
            {lang !== "en" && <p className="hint" style={{ margin: 0 }}>English: {i.english}</p>}
            <label><span>{i.key}{i.custom ? " · changed" : ""}</span><textarea rows={2} value={cur} onChange={(e) => setEdit({ ...edit, [i.key]: e.target.value })} /></label>
            <button className="btn alt" type="button" disabled={cur === i.value || cur.trim() === ""} onClick={() => send(i.key, cur)}>Save</button>
            {i.custom && <button className="btn alt" type="button" onClick={() => send(i.key, null)}>Back to default</button>}
          </div>
        );
      })}
      {items && items.length > shown.length && <p className="hint">Showing {shown.length}. Use search to find others.</p>}
      {msg && <p className="hint">{msg}</p>}
    </>
  );
}

function Languages() {
  const [list, setList] = useState<Lang[] | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { call<{ languages: Lang[] }>("/api/admin/languages").then((r) => r.ok && setList(r.data.languages)); }, []);
  if (!list) return <PageLoader />;

  const save = async (next: Lang[]) => {
    setMsg("");
    const r = await call<{ error?: string }>("/api/admin/languages", { languages: next });
    if (r.ok) { setList(next); setCode(""); setName(""); setMsg("Saved. Customers see it within about a minute."); }
    else setMsg("Not saved: " + (r.data.error ?? r.status));
  };
  return (
    <>
      <div className="card">
        <h2>Languages</h2>
        <p className="hint">Customers can switch between the languages that are on. English always stays on, because any text that is not translated yet is shown in English.</p>
        {list.map((l) => (
          <div key={l.code} style={{ marginBottom: 10 }}>
            <strong>{l.name}</strong> <span className="hint">({l.code}) {l.enabled ? "· on" : "· off"}</span>
            {l.code !== "en" && (
              <button className="btn alt" type="button" onClick={() => save(list.map((x) => (x.code === l.code ? { ...x, enabled: !x.enabled } : x)))}>
                {l.enabled ? "Switch off" : "Switch on"}
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="card">
        <h2>Add a language</h2>
        <p className="hint">Add it here, then fill the translations in the Texts tab. Add it switched off while you work, and switch it on when it is ready.</p>
        <div className="two">
          <label><span>Code (2 letters, e.g. hi)</span><input value={code} maxLength={3} onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z]/g, ""))} /></label>
          <label><span>Name in its own letters</span><input value={name} maxLength={30} placeholder="हिन्दी" onChange={(e) => setName(e.target.value)} /></label>
        </div>
        <button className="btn" type="button" disabled={code.length < 2 || !name.trim() || list.some((l) => l.code === code)} onClick={() => save([...list, { code, name: name.trim(), enabled: false }])}>
          Add (switched off)
        </button>
      </div>
      {msg && <p className="hint">{msg}</p>}
    </>
  );
}

/** Shrinks a picture to at most 256 px and keeps transparency. */
function toLogoDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const u = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 256 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => { URL.revokeObjectURL(u); reject(new Error("bad image")); };
    img.src = u;
  });
}

function Business() {
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [androidUrl, setAndroidUrl] = useState("");
  const [iosUrl, setIosUrl] = useState("");
  const [logoV, setLogoV] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    call<{ phone: string; email: string; logoV: number | null; androidUrl: string; iosUrl: string }>("/api/admin/business").then((r) => {
      if (!r.ok) return;
      setPhone(r.data.phone); setEmail(r.data.email); setLogoV(r.data.logoV); setAndroidUrl(r.data.androidUrl); setIosUrl(r.data.iosUrl);
    });
  }, []);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try { setPicked(await toLogoDataUrl(f)); setRemoveLogo(false); setMsg(""); } catch { setMsg("That file is not a picture."); }
  };
  const save = async () => {
    const body: Record<string, unknown> = { phone, email, androidUrl, iosUrl };
    if (picked) body.logo = picked; else if (removeLogo) body.logo = null;
    const r = await call<{ error?: string; logoV?: number | null }>("/api/admin/business", body);
    if (!r.ok) { setMsg("Not saved: " + (r.data.error ?? r.status)); return; }
    setLogoV(r.data.logoV ?? null); setPicked(null); setRemoveLogo(false);
    setMsg("Saved. Customers see it within about a minute.");
  };
  const shown = picked ?? (!removeLogo && logoV ? `/api/logo?v=${logoV}` : null);
  return (
    <div className="card">
      <h2>Business details</h2>
      <p className="hint">These show on every screen: the call button, WhatsApp link, login help text, profile and the logo.</p>
      <label>
        <span>Mobile / WhatsApp number (10 digits)</span>
        <input inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} />
      </label>
      <label>
        <span>Support email (optional)</span>
        <input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="support@example.com" />
      </label>
      <h2 style={{ marginTop: 14 }}>App download links</h2>
      <p className="hint">Shown with a QR code on the website. Leave empty to show "Coming soon". Must start with https://</p>
      <label><span>Android (Play Store) link</span><input type="url" inputMode="url" value={androidUrl} onChange={(e) => setAndroidUrl(e.target.value)} /></label>
      <label><span>iPhone (App Store) link</span><input type="url" inputMode="url" value={iosUrl} onChange={(e) => setIosUrl(e.target.value)} /></label>
      <h2 style={{ marginTop: 14 }}>Logo</h2>
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 10 }}>
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="" style={{ width: 72, height: 72, objectFit: "contain", background: "#ffc928", borderRadius: 16 }} />
        ) : (
          <span className="hint">Built-in logo (hands on a steering wheel)</span>
        )}
      </div>
      <label>
        <span>Upload a new logo (PNG, JPG or WebP, square looks best)</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      {(logoV || picked) && (
        <button className="btn alt" type="button" onClick={() => { setPicked(null); setRemoveLogo(true); }}>Go back to the built-in logo</button>
      )}
      <button className="btn" type="button" onClick={save}>Save business details</button>
      {msg && <p className="hint">{msg}</p>}
      <p className="hint">The app icon on the phone home screen and the Play Store icon are part of the Android app file. Changing them needs a new app build.</p>
    </div>
  );
}

function View() {
  const [tab, setTab] = useState<"rates" | "commission" | "business" | "texts" | "languages" | "districts" | "areas" | "cars">("rates");
  return (
    <>
      <div className="chips" style={{ marginBottom: 14 }}>
        {([["rates", "Rates"], ["commission", "Commission"], ["business", "Business"], ["texts", "Texts"], ["languages", "Languages"], ["districts", "States & districts"], ["areas", "Areas"], ["cars", "Cars"]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === "rates" && <Rates />}
      {tab === "commission" && <Commission />}
      {tab === "business" && <Business />}
      {tab === "texts" && <Texts />}
      {tab === "languages" && <Languages />}
      {tab === "districts" && <Places />}
      {tab === "areas" && <Areas />}
      {tab === "cars" && <Cars />}
    </>
  );
}

export default function AdminSettings() {
  return <AdminGuard superOnly>{() => <View />}</AdminGuard>;
}
