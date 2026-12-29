"use client";

import { BusyOverlay } from "./Loader";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CarMake } from "@/lib/cars";
import type { PricingConfig } from "@/lib/pricing/engine";
import { makeTranslator, type Dicts, type Translator } from "@/lib/i18n";
import type { Trip } from "@/lib/render";

export interface SavedBooking {
  ref: string;
  token: string;
  ts: number;
  kind: Trip["kind"];
  trip?: Trip["trip"];
  date: string;
  endDate?: string;
  from: string;
  to: string;
  total: number;
  /** login that made the booking; older saved entries do not have it */
  mobile?: string;
}

export interface User {
  mobile: string;
  name: string | null;
  isAdmin?: boolean;
  isDriver?: boolean;
  /** set for anyone who has registered as a driver, approved or not */
  driverStatus?: string | null;
}

interface Ctx {
  /** undefined while loading, null when logged out */
  user: User | null | undefined;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  cfg: PricingConfig;
  places: string[];
  districts: string[];
  cars: CarMake[];
  langs: string[];
  /** each language written in its own letters, e.g. { en: "English", ta: "தமிழ்" } */
  langNames: Record<string, string>;
  lang: string;
  setLang: (l: string) => void;
  tr: Translator;
  trEn: Translator;
  draft: Trip | null;
  setDraft: (d: Trip | null) => void;
  bookings: SavedBooking[];
  addBooking: (b: SavedBooking) => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const v = useContext(AppCtx);
  if (!v) throw new Error("AppProvider is missing");
  return v;
}

function readBookings(): SavedBooking[] {
  try {
    return JSON.parse(localStorage.getItem("bookings") ?? "[]") as SavedBooking[];
  } catch {
    return [];
  }
}

export function AppProvider({
  cfg,
  dicts: firstDicts,
  languages,
  places,
  districts,
  cars,
  children,
}: {
  cfg: PricingConfig;
  /** English only. Other languages are loaded when needed. */
  dicts: Dicts;
  languages: { code: string; name: string }[];
  places: string[];
  districts: string[];
  cars: CarMake[];
  children: ReactNode;
}) {
  const [dicts, setDicts] = useState<Dicts>(firstDicts);
  const langs = useMemo(() => languages.map((l) => l.code), [languages]);
  const langNames = useMemo(() => Object.fromEntries(languages.map((l) => [l.code, l.name])), [languages]);
  const [lang, setLangState] = useState("en");
  const [draft, setDraft] = useState<Trip | null>(null);
  const [bookings, setBookings] = useState<SavedBooking[]>([]);
  const [user, setUser] = useState<User | null | undefined>(undefined);

  const refreshUser = useCallback(async () => {
    try {
      const r = await fetch("/api/me", { cache: "no-store" });
      setUser(r.ok ? ((await r.json()) as { user: User | null }).user : null);
    } catch {
      setUser(null);
    }
  }, []);

  const [leaving, setLeaving] = useState(false);
  const logout = useCallback(async () => {
    setLeaving(true);
    const seen = new Promise((done) => setTimeout(done, 600)); // long enough to be noticed
    // This phone stops getting this person's push notifications.
    try {
      const token = localStorage.getItem("push_token");
      if (token) {
        await fetch("/api/push/register", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) }).catch(() => undefined);
        localStorage.removeItem("push_token");
      }
    } catch {
      /* ignore */
    }
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    await seen;
    setUser(null);
    setLeaving(false);
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);


  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("lg");
    } catch {
      /* private mode */
    }
    const device = (navigator.language || "").slice(0, 2).toLowerCase();
    setLangState(saved && langs.includes(saved) ? saved : langs.includes(device) ? device : "en");
    setBookings(readBookings());
  }, [langs]);

  // Texts of a language other than English are fetched once, kept on the phone, and refreshed in the background.
  useEffect(() => {
    if (lang === "en" || !langs.includes(lang)) return;
    let live = true;
    const put = (d: Dicts[string]) => live && setDicts((x) => ({ ...x, [lang]: { ...d, langName: langNames[lang] } }));
    try {
      const cached = localStorage.getItem(`dict_${lang}`);
      if (cached) put(JSON.parse(cached));
    } catch {
      /* ignore */
    }
    fetch(`/api/lang/${lang}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        put(d);
        try {
          localStorage.setItem(`dict_${lang}`, JSON.stringify(d));
        } catch {
          /* ignore */
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [lang, langs, langNames]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: string) => {
    setLangState(l);
    try {
      localStorage.setItem("lg", l);
    } catch {
      /* ignore */
    }
  }, []);

  const addBooking = useCallback((b: SavedBooking) => {
    setBookings((prev) => {
      const next = [b, ...prev].slice(0, 30);
      try {
        localStorage.setItem("bookings", JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const tr = useMemo(() => makeTranslator(cfg, dicts, lang), [cfg, dicts, lang]);
  const trEn = useMemo(() => makeTranslator(cfg, dicts, "en"), [cfg, dicts]);

  const value: Ctx = { cars, districts, user, refreshUser, logout, cfg, places, langs, langNames, lang, setLang, tr, trEn, draft, setDraft, bookings, addBooking };
  return <AppCtx.Provider value={value}>{children}<BusyOverlay show={leaving} /></AppCtx.Provider>;
}
