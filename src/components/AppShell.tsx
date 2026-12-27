"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp } from "./AppProvider";
import Bell from "./Bell";
import Logo from "./Logo";
import { PageLoader } from "./Loader";
import PushSetup from "./PushSetup";

const SUB: Record<string, string> = {
  "/": "tag",
  "/review": "sub2",
  "/bookings": "tabBookings",
  "/package": "tabPackage",
  "/profile": "tabProfile",
  "/terms": "termsTitle",
  "/calculator": "calcTitle",
  "/login": "loginTitle",
  "/booking": "bkTitle",
  "/notifications": "notifTitle",
  "/driver": "drvDash",
  "/driver/register": "drvRegTitle",
  "/driver/trips": "drvTrips",
};
/** The text key for the line under the title. An exact page match wins, otherwise the longest matching parent path. */
const subFor = (path: string): string | undefined => {
  if (SUB[path]) return SUB[path];
  const parent = Object.keys(SUB).filter((k) => k !== "/" && path.startsWith(k + "/")).sort((a, b) => b.length - a.length)[0];
  return parent ? SUB[parent] : undefined;
};
const TABS: [string, string, string][] = [
  ["/", "🏠", "tabHome"],
  ["/bookings", "🎫", "tabBookings"],
  ["/package", "₹", "tabPackage"],
  ["/profile", "👤", "tabProfile"],
];

/** Admins and registered drivers are not offered the customer pages (approved or not, for drivers). */
const DRIVER_TABS: [string, string, string][] = [
  ["/driver", "🚗", "tabDash"],
  ["/driver/trips", "🎫", "drvTrips"],
  ["/package", "₹", "tabPackage"],
  ["/profile", "👤", "tabProfile"],
];
const ADMIN_TABS: [string, string, string][] = [
  ["/admin", "🛠️", "adminLink"],
  ["/package", "₹", "tabPackage"],
  ["/profile", "👤", "tabProfile"],
];
const CUSTOMER_ONLY = ["/", "/book", "/review", "/bookings"];

export default function AppShell({ children, sub }: { children: ReactNode; sub?: string }) {
  const { cfg, tr, lang, langs, langNames, setLang, user } = useApp();
  const path = usePathname();
  const router = useRouter();
  const driverOnly = !!(user?.isDriver || user?.driverStatus) && !user.isAdmin;
  const admin = !!user?.isAdmin;
  const leaving = (admin || driverOnly) && CUSTOMER_ONLY.includes(path);
  // Drivers always land on their dashboard; before approval it shows what is left to do.
  const home = admin ? "/admin" : driverOnly ? "/driver" : "/";
  useEffect(() => {
    if (leaving) router.replace(home);
  }, [leaving, home, router]);
  const tabs = admin ? ADMIN_TABS : !driverOnly ? TABS : DRIVER_TABS.filter((x) => user?.isDriver || x[0] !== "/driver/trips").map((x): [string, string, string] => (x[0] === "/driver" ? [home, x[1], x[2]] : x));
  const active = (href: string) => path === href || (href === "/admin" && path.startsWith("/admin/"));
  const next = langs[(langs.indexOf(lang) + 1) % langs.length];
  const subKey = sub ?? subFor(path) ?? "tag";
  const hasForm = path === "/book" || path === "/review" || (path.startsWith("/admin") && !admin) || (path === "/driver/register" && !driverOnly);

  return (
    <>
      <div className="bar">
        {path !== home && !leaving && (
          <button className="ib" type="button" aria-label="Back" onClick={() => router.back()}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        )}
        {(path === home || leaving) && <Logo bg="#ffc928" />}
        <h1>
          ActingDrivers4U<small>{tr.t(subKey)}</small>
        </h1>
        <button className="ib t" type="button" onClick={() => setLang(next)}>
          {langNames[next]}
        </button>
        <Bell />
        <a className="ib" href={`tel:+${cfg.business.phone}`} aria-label="Call">
          📞
        </a>
      </div>
      <PushSetup />
      {leaving ? <PageLoader /> : children}
      {!hasForm && (
        <nav className="tabs" style={{ gridTemplateColumns: `repeat(${tabs.length},1fr)` }}>
          {tabs.map(([href, icon, key]) => (
            <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={active(href) ? "on" : undefined}>
              <i>{icon}</i>
              <span>{tr.t(key)}</span>
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}