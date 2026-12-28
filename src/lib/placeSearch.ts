/** Matching for the type-to-search boxes. Names that start with the typed text come first, then names that contain it. */
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** A district or area name: English letters, digits and the few marks used in place names. */
export const PLACE_RE = /^[A-Za-z0-9][A-Za-z0-9 .()'&-]{1,59}$/;

// The same Indian name is spelled many ways: Avadi / Aavadi, Poonamallee / Punamalli, Pazhavanthangal / Palavanthangal.
const soundWord = (w: string) =>
  w.length < 3 || /^([0-9]+|[ivx]+)$/.test(w) // initials, door and phase numbers stay as they are
    ? w
    : w
        .replace(/zh/g, "l")
        .replace(/([bdgjkst])h/g, "$1")
        .replace(/w/g, "v")
        .replace(/ee/g, "i")
        .replace(/oo|ou/g, "u")
        .replace(/ay/g, "ai")
        .replace(/iy/g, "i")
        .replace(/y$/, "i")
        .replace(/([a-z])\1+/g, "$1");

/** How a name sounds, without spaces, so that different spellings compare equal. */
export const soundKey = (s: string) => norm(s).split(" ").map(soundWord).join("");

// names are searched again and again (all of India), so their keys are kept
const keys = new Map<string, string>();
const keyOf = (name: string) => {
  let k = keys.get(name);
  if (k === undefined) keys.set(name, (k = soundKey(name)));
  return k;
};

/** Spelled as typed comes first (start, then inside), then names that only sound like it. */
export function searchNames<T>(list: T[], q: string, text: (x: T) => string, limit = 20): T[] {
  const n = norm(q);
  if (!n) return list.slice(0, limit);
  const sound = soundKey(q);
  const found: T[][] = [[], [], [], []];
  for (const x of list) {
    const t = norm(text(x));
    if (t.startsWith(n)) found[0].push(x);
    else if (t.includes(n)) found[1].push(x);
    else if (sound.length >= 3) {
      const k = keyOf(t);
      if (k.startsWith(sound)) found[2].push(x);
      else if (k.includes(sound)) found[3].push(x);
    }
    if (found[0].length >= limit) break;
  }
  return found.flat().slice(0, limit);
}

/** Joins lists of places, keeping the first of each name. */
export function mergeByName<T extends { name: string }>(...lists: T[][]): T[] {
  const seen = new Map<string, T>();
  for (const list of lists) for (const x of list) if (!seen.has(norm(x.name))) seen.set(norm(x.name), x);
  return [...seen.values()];
}
