"use client";

import ReviewBooking from "./ReviewBooking";
import { trackLead } from "@/lib/trackLead";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { dayCount, maxHourlyHours, quote, validateQuoteInput, type PackageKind, type TripType } from "@/lib/pricing/engine";
import { earliestStart, FORM_GRACE_MIN, isBeforeEarliest } from "@/lib/time";
import { kindKey, toKey, type Trip } from "@/lib/render";
import { useApp } from "./AppProvider";
import BreakupModal from "./BreakupModal";
import CarPicker from "./CarPicker";
import { Verified } from "./ui";
import { LocationInput } from "./PlaceSearch";
import { useFieldErrors } from "./fields";

const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick}>
    {children}
  </button>
);

export default function BookForm({ initialKind, initialPref, fromTile }: { initialKind: PackageKind; initialPref: "Any" | "Woman"; fromTile?: boolean }) {
  const { cfg, tr, draft, setDraft, user } = useApp();
  const { t } = tr;
  const fieldErrors = useFieldErrors();
  const [f, setF] = useState<Trip>(
    () =>
      draft ?? {
        kind: initialKind, trip: "Round", pref: initialPref, date: "", time: "", hours: cfg.hourly.minHours,
        endDate: "", endTime: "", district: "", from: "", to: "", name: "", mobile: "", car: "", gear: "Manual",
      },
  );
  const [prev, setPrev] = useState<{ id: number; name: string; isWoman: boolean; trips: number; lastRef: string }[]>([]);
  const [modal, setModal] = useState(false);
  const [tried, setTried] = useState(false);
  const set = (p: Partial<Trip>) => setF((s) => ({ ...s, ...p }));
  const earliest = useMemo(() => earliestStart(cfg), [cfg]);

  // Fill date/time on the client only, so server and client HTML agree.
  useEffect(() => {
    if (!f.date) setF((s) => ({ ...s, date: earliest.date, time: earliest.time, endDate: earliest.date }));
    if (!draft) setF((s) => ({ ...s, kind: initialKind, pref: initialPref }));
    // the woman-driver choice is made on the home screen, so the latest tap there wins over an unfinished form
    else if (fromTile) setF((s) => ({ ...s, pref: initialPref }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (user) setF((s) => ({ ...s, mobile: user.mobile, name: user.name ?? "" }));
  }, [user]);

  // opening the form counts as a look, for the office's follow-up list
  const loggedIn = !!user;
  useEffect(() => {
    if (loggedIn) trackLead("form", { kind: initialKind });
  }, [loggedIn, initialKind]);

  // Drivers this customer has travelled with before.
  useEffect(() => {
    if (!user) return setPrev([]);
    let live = true;
    fetch("/api/me/drivers", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { drivers: [] }))
      .then((d: { drivers: typeof prev; last?: { car: string; gear: Trip["gear"] } | null }) => {
        if (!live) return;
        setPrev(d.drivers);
        // fill the car from the latest booking, unless one is already chosen
        if (d.last) setF((s) => (s.car ? s : { ...s, car: d.last!.car, gear: d.last!.gear }));
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [user]);
  const offered = prev.filter((p) => f.pref !== "Woman" || p.isWoman);
  // A woman-driver request cannot keep a man driver as the favourite.
  useEffect(() => {
    if (f.preferredDriverId && !offered.some((p) => p.id === f.preferredDriverId)) setF((s) => ({ ...s, preferredDriverId: undefined, preferredDriverName: undefined }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.pref, prev]);

  const day = f.kind !== "Hourly";
  const maxH = maxHourlyHours(cfg);
  const hoursList = Array.from({ length: maxH - cfg.hourly.minHours + 1 }, (_, i) => cfg.hourly.minHours + i);
  const input = { kind: f.kind, trip: f.trip, date: f.date, time: f.time, hours: f.hours, endDate: f.endDate, endTime: f.endTime };
  const q = useMemo(() => {
    if (!f.date || !f.time || (day && !f.endDate)) return null;
    if (validateQuoteInput(cfg, input)) return null;
    return quote(cfg, input);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, f.kind, f.trip, f.date, f.time, f.hours, f.endDate, f.endTime]);
  const tooSoon = !!f.date && !!f.time && isBeforeEarliest(cfg, f.date, f.time, Date.now(), FORM_GRACE_MIN);
  const n = day && f.date && f.endDate ? dayCount(f.date, f.endDate) : 0;
  const backTooEarly = day && !!f.endTime && !!f.endDate && f.endDate === f.date && f.endTime <= f.time;
  const header: [string, string][] = [[t("type"), t(kindKey(f.kind))], [t("date"), f.date ? tr.date(f.date) : ""], [t("starttime"), f.time ? tr.time(f.time) : ""]];

  const [review, setReview] = useState(false);
  useEffect(() => {
    if (!review) return;
    const shut = () => setReview(false);
    window.addEventListener("popstate", shut);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("popstate", shut); document.body.style.overflow = ""; };
  }, [review]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!q || tooSoon) return;
    setDraft(f);
    // its own history entry, so the phone's Back button closes the sheet
    window.history.pushState(null, "");
    setReview(true);
  };

  return (
    <>
    <form onSubmit={submit} {...fieldErrors} className="wrap">
      <div className="seg">
        {(["Hourly", "Day", "Hill"] as PackageKind[]).map((k) => (
          <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => set({ kind: k })}>
            {t(k === "Hourly" ? "segLocal" : k === "Day" ? "segOut" : "segHill")}
          </button>
        ))}
      </div>
      {f.kind === "Hill" && <p className="hint" style={{ margin: "-6px 0 12px" }}>{t("hillNote")}</p>}

      <div className="card">
        <h2>{t("trip")}</h2>
        <div className="chips">
          {(["Round", "Single"] as TripType[]).map((x) => (
            <Chip key={x} on={f.trip === x} onClick={() => set({ trip: x })}>
              {t(x === "Round" ? "round" : "single")}
            </Chip>
          ))}
        </div>
        <p className="hint">{t("tnote")}</p>
        {/* the district comes from the pickup place that is picked */}
        <LocationInput label={t("pickup")} value={f.from} area={f.area} onChange={(from) => set({ from })} onPlace={(p) => set({ area: p.area, district: p.district })} />
        <LocationInput label={t(toKey(f.trip))} value={f.to} onChange={(to) => set({ to })} />
      </div>

      <div className="card">
        <h2>{t("when")}</h2>
        <div className="two">
          <label>
            <span>{day ? t("from") : t("date")}</span>
            <input type="date" required value={f.date} min={earliest.date} onChange={(e) => set({ date: e.target.value, endDate: f.endDate && f.endDate < e.target.value ? e.target.value : f.endDate })} />
          </label>
          {day && (
            <label>
              <span>{t("todate")}</span>
              <input type="date" required value={f.endDate} min={f.date || earliest.date} onChange={(e) => set({ endDate: e.target.value })} />
            </label>
          )}
          <label>
            <span>{t("starttime")}</span>
            <input type="time" required value={f.time} onChange={(e) => set({ time: e.target.value })} />
          </label>
          {day && (
            <label>
              <span>{t("returnTime")}</span>
              <input type="time" value={f.endTime ?? ""} onChange={(e) => set({ endTime: e.target.value })} />
            </label>
          )}
        </div>
        {n > 0 && <p className="dinfo">📅 {t("dsel", { n })}</p>}
        {day && !backTooEarly && <p className="hint">{t("returnOptional")}</p>}
        {backTooEarly && <p className="hint err">{t("returnAfter")}</p>}
        {!day && (
          <div style={{ marginTop: 12 }}>
            <label style={{ marginBottom: 0 }}>
              <span>{t("hours")}</span>
            </label>
            <div className="chips">
              {hoursList.map((h) => (
                <Chip key={h} on={f.hours === h} onClick={() => set({ hours: h })}>
                  {h}
                </Chip>
              ))}
            </div>
          </div>
        )}
        <p className={tried && tooSoon ? "hint err" : "hint"}>
          {tried && tooSoon
            ? t("early", { time: tr.time(earliest.time) })
            : t("hint", { when: earliest.date === f.date || !f.date ? t("today") : tr.date(earliest.date), time: tr.time(earliest.time) })}
        </p>
      </div>

      <div className="card">
        <h2>{t("car")}</h2>
        {/* not required: it can also be added on the booking page */}
        <CarPicker value={f.car} onChange={(car) => set({ car })} optional />
        {f.car && (
          <div className="chips">
            {(["Manual", "Automatic"] as const).map((x) => (
              <Chip key={x} on={f.gear === x} onClick={() => set({ gear: x })}>
                {t(x === "Manual" ? "manual" : "auto")}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {offered.length > 0 && (
        <div className="card">
          <h2>{t("prevTitle")}</h2>
          <p className="hint">{t("prevHint")}</p>
          <button type="button" className={f.preferredDriverId ? "pdrv" : "pdrv on"} aria-pressed={!f.preferredDriverId} onClick={() => set({ preferredDriverId: undefined, preferredDriverName: undefined })}>
            <span>{t("prevNone")}</span>
          </button>
          {offered.map((p) => (
            <button key={p.id} type="button" className={f.preferredDriverId === p.id ? "pdrv on" : "pdrv"} aria-pressed={f.preferredDriverId === p.id} onClick={() => set({ preferredDriverId: p.id, preferredDriverName: p.name })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/bookings/${p.lastRef}/driver-photo`} alt="" width={40} height={40} loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
              <span>
                <b>{p.name}</b>
                <small>{t("prevTrips", { n: p.trips })}</small>
              </span>
              <Verified label={t("verified")} />
            </button>
          ))}
        </div>
      )}

      <details className="card more">
        <summary>
          <span>
            <b>{t("seeRates")}</b>
          </span>
        </summary>
        <ul className="fares">
          {[["r1", "⏱️"], ["r2", "⏳"], ["r3", "📅"], ["r4", "🌙"], ["r5", "⛰️"]]
            // the second hourly line only makes sense when there is a second rate
            .filter(([k]) => k !== "r2" || cfg.slabs.filter((x) => x.upToHours >= cfg.hourly.minHours).length > 1)
            .map(([k, icon]) => (
            <li key={k}>
              <i aria-hidden="true">{icon}</i>
              {/* amounts are picked out in bold; the texts themselves stay editable by the admin */}
              <span>{t(k).split(/(₹\s?[\d,]+)/).map((part, n) => (n % 2 ? <b key={n}>{part}</b> : part))}</span>
            </li>
          ))}
        </ul>
      </details>
      <p className="notice">{t("stayNote")}</p>

      <div className="act">
        <div>
          <div className="tot">
            <small>{t("approx")}</small>
            <b className={q ? undefined : "pick"}>{q ? tr.money(q.total) : t("pick")}</b>
            {q && (
              <button type="button" className="lnk" onClick={() => setModal(true)}>
                {t("pbLink")}
              </button>
            )}
          </div>
          <button className="btn" type="submit">
            {t("review")}
          </button>
        </div>
      </div>
      <BreakupModal open={modal} onClose={() => setModal(false)} q={q} header={header} />
    </form>
    {/* outside the form: its ticks and buttons are not part of it */}
    {review && (
      <div className="modal" onClick={(e) => e.target === e.currentTarget && window.history.back()}>
        <div className="sheet rvsheet" role="dialog" aria-modal="true" aria-label={t("summary")}>
          <div className="shead">
            <h2>{t("summary")}</h2>
            <button type="button" aria-label={t("close")} onClick={() => window.history.back()}>✕</button>
          </div>
          <ReviewBooking inSheet />
        </div>
      </div>
    )}
    </>
  );
}
