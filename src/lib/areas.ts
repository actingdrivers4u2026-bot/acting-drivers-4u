/** A locality with its map position, used to find the drivers nearest to a pickup. */
export interface Area {
  district: string;
  name: string;
  /** places a user added may have no position yet */
  lat?: number;
  lng?: number;
}

const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The area named in a piece of text, looked up only within the district. A place is usually written as
 * "door and street, area", so when several names appear the last one wins, then the longest.
 */
export function findArea(areas: Area[], district: string | null | undefined, text: string | null | undefined): Area | null {
  const hay = ` ${norm(text)} `;
  let best: Area | null = null;
  let end = -1;
  for (const a of areas) {
    const n = norm(a.name);
    if (a.district !== district || !n) continue;
    const i = hay.lastIndexOf(` ${n} `);
    if (i < 0) continue;
    const e = i + n.length;
    if (e > end || (e === end && best && n.length > norm(best.name).length)) [best, end] = [a, e];
  }
  return best;
}

/**
 * The admin's list for one district, one area per line: "Porur, 13.0325, 80.1583" (the numbers as copied
 * from a map). Returns null if any line is not understood, is outside India, or repeats a name.
 */
export function parseAreaLines(district: string, text: unknown): Area[] | null {
  if (typeof text !== "string" || !district) return null;
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length > 500) return null;
  const out: Area[] = [];
  for (const line of lines) {
    // "Name" or "Name, latitude, longitude"
    const m = /^([A-Za-z0-9][A-Za-z0-9 .()'&-]{1,59}?)(?:\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?))?$/.exec(line);
    if (!m) return null;
    const name = m[1].replace(/\s+/g, " ");
    const [lat, lng] = m[2] === undefined ? [undefined, undefined] : [Number(m[2]), Number(m[3])];
    if (lat !== undefined && lng !== undefined && (lat < 6 || lat > 38 || lng < 68 || lng > 98)) return null;
    if (out.some((a) => norm(a.name) === norm(name))) return null;
    out.push(lat === undefined ? { district, name } : { district, name, lat, lng });
  }
  return out;
}
export const areaLines = (areas: Area[], district: string) => areas.filter((a) => a.district === district).map((a) => (a.lat === undefined ? a.name : `${a.name}, ${a.lat}, ${a.lng}`)).join("\n");
