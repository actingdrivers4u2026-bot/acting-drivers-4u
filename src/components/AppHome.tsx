"use client";

import Link from "next/link";
import Logo from "@/components/Logo";
import { useApp } from "@/components/AppProvider";
import Tour from "@/components/Tour";
import TripPin from "@/components/TripPin";

const TILES = [
  ["c1", "🚗", "local", "localSub", "/book?kind=Hourly"],
  ["c2", "🧳", "out", "outSub", "/book?kind=Day"],
  ["c3", "⛰️", "hill", "hillSub", "/book?kind=Hill"],
  ["c4", "👩", "women", "womenSub", "/book?kind=Hourly&pref=Woman"],
] as const;

/** The app's home screen: "/" in the phone app, /home on the website. */
export default function AppHome({ tour = false }: { tour?: boolean }) {
  const { tr, user } = useApp();
  const { t } = tr;
  return (
    <>
      {tour && <Tour />}
      <div className="wrap">
        <TripPin />
        <div className="hero">
          <span style={{ position: "absolute", right: -10, bottom: -10, opacity: 0.1, width: 120, height: 120 }}>
            <Logo color="#fff" />
          </span>
          <h2>{t("heroTitle")}</h2>
          <p>{t("heroSub")}</p>
          <Link className="btn" href="/book">
            {t("heroBtn")}
          </Link>
        </div>
        <div className="tiles">
          {TILES.map(([c, ico, title, sub, href]) => (
            <Link key={c} className="tile" href={href}>
              <span className={`ico ${c}`}>{ico}</span>
              <b>{t(title)}</b>
              <small>{t(sub)}</small>
            </Link>
          ))}
        </div>
        <div className="card">
          <h2>{t("how")}</h2>
          {["step1", "step2", "step3"].map((k, i) => (
            <div className="step" key={k}>
              <i>{i + 1}</i>
              <span>{t(k)}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <h2>{t("why")}</h2>
          <div className="rates">
            {["why1", "why2", "why3", "why4"].map((k) => (
              <span key={k}>{t(k)}</span>
            ))}
          </div>
        </div>
        <Link className="btn alt" href="/package">
          {t("viewPkg")}
        </Link>
        <Link className="btn alt" href="/calculator">
          {t("btnCalc")}
        </Link>
      </div>
    </>
  );
}
