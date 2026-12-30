"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp } from "./AppProvider";
import Bell from "./Bell";
import Logo from "./Logo";
import { PageLoader } from "./Loader";
import PushSetup from "./PushSetup";
import { markInside, useNative } from "@/lib/native";
import { useLiveBooking } from "./useLiveBooking";

const SUB: Record<string, string> = {
  "/": "tag",
  "/home": "tag",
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
  ["/bookings", "🚘", "tabBookings"],
  ["/package", "₹", "tabPackage"],
  ["/profile", "👤", "tabProfile"],
];

/** Admins and registered drivers are not offered the customer pages (approved or not, for drivers). */
const DRIVER_TABS: [string, string, string][] = [
  ["/driver", "🚗", "tabDash"],
  ["/driver/trips", "🛣️", "drvTrips"],
  ["/package", "₹", "tabPackage"],
  ["/profile", "👤", "tabProfile"],
];
const ADMIN_TABS: [string, string, string][] = [
  ["/admin", "🛠️", "adminLink"],
  ["/package", "₹", "tabPackage"],
  ["/profile", "👤", "tabProfile"],
];
const CUSTOMER_ONLY = ["/", "/home", "/book", "/review", "/bookings"];

export default function AppShell({ children, sub }: { children: ReactNode; sub?: string }) {
  const { cfg, tr, lang, langs, langNames, setLang, user } = useApp();
  const path = usePathname();
  const router = useRouter();
  const driverOnly = !!(user?.isDriver || user?.driverStatus) && !user.isAdmin;
  const admin = !!user?.isAdmin;
  const native = useNative();
  // on the website "/" is the page about the app, which everyone may see
  const leaving = (admin || driverOnly) && CUSTOMER_ONLY.includes(path) && (path !== "/" || native === true);
  // Drivers always land on their dashboard; before approval it shows what is left to do.
  // a customer's home screen: on the website "/" is the page about the app, so it is /home there
  const home = admin ? "/admin" : driverOnly ? "/driver" : native === false ? "/home" : "/";
  useEffect(() => {
    if (leaving) router.replace(home);
  }, [leaving, home, router]);
  useEffect(() => {
    if (path !== "/") markInside();
  }, [path]);
  const tabs = admin ? ADMIN_TABS : !driverOnly ? TABS.map((x): [string, string, string] => (x[0] === "/" ? [home, x[1], x[2]] : x)) : DRIVER_TABS.filter((x) => user?.isDriver || x[0] !== "/driver/trips").map((x): [string, string, string] => (x[0] === "/driver" ? [home, x[1], x[2]] : x));
  // not on the website home page, which has no tabs
  const live = useLiveBooking(!!user && !admin && !driverOnly && (path !== "/" || native === true), path);
  // the same badge for a driver, on My trips
  const duty = useLiveBooking(!!user?.isDriver && driverOnly, path, "/api/driver/history?dot=1");
  const badge: Record<string, typeof live> = { "/bookings": live, "/driver/trips": duty };
  const active = (href: string) => path === href || (href === "/admin" && path.startsWith("/admin/"));
  const next = langs[(langs.indexOf(lang) + 1) % langs.length];
  const subKey = sub ?? subFor(path) ?? "tag";
  const hasForm = path === "/book" || path === "/review" || (path.startsWith("/admin") && !admin) || (path === "/driver/register" && !driverOnly);

  // the website home page has its own header and footer: no app bar or bottom tabs
  if (path === "/" && native !== true) return native === null ? <PageLoader /> : <>{children}</>;

  return (
    <>
      <div className="bar">
        {path !== home && path !== "/" && !leaving && (
          <button className="ib" type="button" aria-label="Back" onClick={() => router.back()}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        )}
        {(path === home || path === "/" || leaving) && <Logo bg="#ffc928" />}
        <h1>
          Acting Drivers 4U<small>{tr.t(subKey)}</small>
        </h1>
        <button className="ib t" type="button" onClick={() => setLang(next)}>
          {langNames[next]}
        </button>
        <Bell />
      </div>
      <PushSetup />
      {leaving ? <PageLoader /> : children}
      {!hasForm && (
        <nav className="tabs" style={{ gridTemplateColumns: `repeat(${tabs.length},1fr)` }}>
          {tabs.map(([href, icon, key]) => (
            <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={active(href) ? "on" : undefined}>
              <i>
                {icon}
                {badge[href] && <em className={badge[href]!}>{badge[href] === "live" ? "LIVE" : ""}</em>}
              </i>
              <span>{tr.t(key)}</span>
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}