import type { Area } from "./areas";
import pricingJson from "@/data/pricing.json";
import enJson from "@/data/i18n/en.json";
import taJson from "@/data/i18n/ta.json";
import locations from "@/data/locations.json";
import districtsJson from "@/data/districts.json";
import statesJson from "@/data/geo/states.json";
import { activeDistricts, stateMap } from "./states";
import carsJson from "@/data/cars.json";
import areasJson from "@/data/areas.json";
import type { CarMake } from "./cars";
import { getSetting } from "./db";
import type { PricingConfig } from "./pricing/engine";
import type { Dicts, Dict } from "./i18n";
import { DEFAULT_LANGS, type LangInfo } from "./languages";

const fallbackDicts: Dicts = { en: enJson as Dict, ta: taJson as Dict };
export const languages = Object.keys(fallbackDicts);

/** Pricing from the database (settings table, key "pricing"), else the JSON file. */
export async function getPricing(): Promise<PricingConfig> {
  const db = await getSetting<PricingConfig>("pricing");
  return db ?? (pricingJson as PricingConfig);
}

/** All languages the admin has set up, including switched-off ones. */
export async function getLanguageList(): Promise<LangInfo[]> {
  return (await getSetting<LangInfo[]>("languages")) ?? DEFAULT_LANGS;
}

/**
 * Text for every ENABLED language: the JSON file (en, ta) merged with the admin's edits (keys "i18n_en", "i18n_ta", "i18n_hi"...).
 * A new language starts empty, so every text not yet translated shows in English.
 */
export async function getDicts(): Promise<Dicts> {
  const out: Dicts = {};
  const on = (await getLanguageList()).filter((x) => x.enabled);
  const rows = await Promise.all(on.map((l) => getSetting<Dict>(`i18n_${l.code}`)));
  on.forEach((l, i) => {
    const db = rows[i];
    const base = fallbackDicts[l.code] ?? {};
    out[l.code] = { ...base, ...(db ?? {}), langName: l.name, loc: String((db ?? {}).loc ?? base.loc ?? `${l.code}-IN`) };
  });
  if (!out.en) out.en = fallbackDicts.en;
  return out;
}

export async function getLocations(): Promise<string[]> {
  const db = await getSetting<string[]>("locations");
  return db ?? (locations as string[]);
}

/** The districts that can be chosen now: switched on, in a state that is not switched off. */
export async function getDistricts(): Promise<string[]> {
  const [on, statesOff, added] = await Promise.all([getSetting<string[]>("districts"), getSetting<string[]>("states_off"), getSetting<Record<string, string>>("district_states")]);
  return activeDistricts(on ?? (districtsJson as string[]), statesOff ?? [], stateMap(statesJson, added ?? {}));
}

export async function getAreas(): Promise<Area[]> {
  return (await getSetting<Area[]>("areas")) ?? (areasJson as Area[]);
}

export async function getCars(): Promise<CarMake[]> {
  return (await getSetting<CarMake[]>("cars")) ?? (carsJson as CarMake[]);
}

/**
 * What every page needs. Only English text is sent with the page; other languages are fetched when a person picks them
 * (see /api/lang/[code]), so adding more languages does not make pages heavier.
 */
export async function getAppConfig() {
  const [pricing, dicts, places, districts, langList, cars] = await Promise.all([getPricing(), getDicts(), getLocations(), getDistricts(), getLanguageList(), getCars()]);
  const languages = langList.filter((l) => l.enabled).map((l) => ({ code: l.code, name: l.name }));
  return { pricing, dicts: { en: dicts.en } as Dicts, languages, places, districts, cars };
}
