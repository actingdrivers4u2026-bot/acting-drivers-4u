// Server side: states, districts and areas. Areas come from the hand-checked list, then the ones people added,
// then the post office directory in src/data/geo.
import statesJson from "@/data/geo/states.json";
import { GEO, type GeoFile } from "@/data/geo";
import type { Area } from "./areas";
import { getAreas, getDistricts } from "./config";
import { dbEnabled, getSetting, rest } from "./db";
import { mergeByName, norm, searchNames } from "./placeSearch";

const STATES = statesJson as Record<string, string[]>;
/** Areas added by users for one district. One row each, so that two districts never overwrite each other. */
export const userKey = (district: string) => `places_${district}`;

/** State by state, only the districts that are switched on. Districts the admin typed in are listed under their state. */
export async function districtStates(): Promise<Record<string, string[]>> {
  const [on, extra] = await Promise.all([getDistricts(), getSetting<Record<string, string>>("district_states")]);
  const stateOf = new Map<string, string>();
  for (const [s, list] of Object.entries(STATES)) for (const d of list) stateOf.set(d, s);
  const out: Record<string, string[]> = {};
  for (const d of on) (out[stateOf.get(d) ?? extra?.[d] ?? "Other"] ??= []).push(d);
  return out;
}

const loaded = new Map<string, Promise<GeoFile>>();
async function directory(district: string): Promise<Area[]> {
  const state = Object.keys(STATES).find((s) => STATES[s].includes(district));
  if (!state || !GEO[state]) return [];
  let file = loaded.get(state);
  if (!file) loaded.set(state, (file = GEO[state]().then((m) => m.default as GeoFile)));
  return ((await file)[district] ?? []).map(([name, lat, lng]) => ({ district, name: String(name), lat: lat as number | undefined, lng: lng as number | undefined }));
}

export async function areasOf(district: string): Promise<Area[]> {
  const [checked, added, rest] = await Promise.all([getAreas(), getSetting<string[]>(userKey(district)), directory(district)]);
  return mergeByName(checked.filter((a) => a.district === district), (added ?? []).map((name) => ({ district, name })), rest);
}

// Every area of India in one list, for the pickup and drop boxes. Built once, on the first search.
export interface Place { area: string; district: string }
type Indexed = Place & { n: string };
const indexed = (area: string, district: string): Indexed => ({ area, district, n: norm(area) });
let everywhere: Promise<Indexed[]> | null = null;
const directoryIndex = () =>
  (everywhere ??= Promise.all(Object.keys(STATES).map(async (s) => (await GEO[s]()).default as GeoFile)).then((files) => [
    ...Object.values(STATES).flat().map((d) => indexed(d, d)),
    ...files.flatMap((f) => Object.entries(f).flatMap(([d, rows]) => rows.map((r) => indexed(String(r[0]), d)))),
  ]));

/** Areas that people or the admin added, for all districts, in one read. */
async function addedPlaces(): Promise<Indexed[]> {
  const checked = (await getAreas()).map((a) => indexed(a.name, a.district));
  if (!dbEnabled()) return checked;
  const res = await rest("settings?key=like.places_*&select=key,value", { next: { revalidate: 60 } }).catch(() => null);
  const rows = res ? ((await res.json()) as { key: string; value: string[] }[]) : [];
  return [...checked, ...rows.flatMap((r) => r.value.map((name) => indexed(name, r.key.slice(userKey("").length))))];
}

/** Places whose name matches, only in the given districts (all of India when `only` is missing). */
export async function searchPlaces(q: string, only?: Set<string>): Promise<Place[]> {
  if (norm(q).length < 2) return [];
  const [added, rest_] = await Promise.all([addedPlaces(), directoryIndex()]);
  const found = [added, rest_].flatMap((list) => searchNames(only ? list.filter((x) => only.has(x.district)) : list, q, (x) => x.n, 15));
  const unique = new Map(found.map((x) => [`${x.n}|${x.district}`, { area: x.area, district: x.district }]));
  return searchNames([...unique.values()], q, (x) => x.area, 15);
}
