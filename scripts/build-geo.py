#!/usr/bin/env python3
"""Builds src/data/geo/*.json and src/data/districts.json from the India Post pincode directory CSV.
Source: "All India Pincode Directory", data.gov.in (Government Open Data License - India).
Usage: python3 scripts/build-geo.py path/to/pincode.csv
"""
import collections, csv, json, math, pathlib, re, statistics, sys

root = pathlib.Path(__file__).resolve().parent.parent
old = json.loads((root / "src/data/districts.json").read_text())
rows = list(csv.DictReader(open(sys.argv[1], encoding="utf-8", errors="replace")))

SMALL = {"and", "of", "the"}
def title(s):
    s = re.sub(r"\s+", " ", s.replace("*", " ")).strip()
    words = [w.lower() for w in s.split(" ")]
    out = " ".join(w if i and w in SMALL else re.sub(r"(^|[\s.(\-])([a-z])", lambda m: m[1] + m[2].upper(), w) for i, w in enumerate(words))
    return out
# keep the spellings already used by saved drivers and bookings
RENAME = {"Kanchipuram": "Kancheepuram", "Kanniyakumari": "Kanniyakumari", "The Nilgiris": "Nilgiris", "Sivaganga": "Sivagangai",
          "Tuticorin": "Thoothukudi", "Thiruvallur": "Tiruvallur", "Thiruvarur": "Tiruvarur"}
STATE_FIX = {"The Dadra and Nagar Haveli and Daman and Diu": "Dadra and Nagar Haveli and Daman and Diu"}

raw = collections.defaultdict(list)
for r in rows:
    state, district = title(r["StateName"]), title(r["District"])
    if not district or district.upper() in ("NA", "N/A"):
        continue
    state = STATE_FIX.get(state, state)
    if state == "Tamil Nadu":
        district = RENAME.get(district, district)
    name = re.sub(r"\s+(B\.?O|S\.?O|H\.?O|G\.?P\.?O)\.?(\s*\(.*\))?$", "", re.sub(r"\s+", " ", r["OfficeName"]).strip(), flags=re.I).strip(" .,-")
    name = re.sub(r"[^A-Za-z0-9 .()'&-]", " ", name)
    name = re.sub(r"\s+", " ", name).strip()[:60]
    if len(name) < 2 or not name[0].isalnum():
        continue
    try:
        lat, lng = float(r["Latitude"]), float(r["Longitude"])
        if not (6 < lat < 38 and 68 < lng < 98):
            lat = lng = None
    except ValueError:
        lat = lng = None
    raw[(state, district)].append((name, lat, lng))

# the same district name in two states gets the state added, so that a name points to one place
count = collections.Counter(d for _, d in raw)
states = collections.defaultdict(dict)
for (state, district), list_ in sorted(raw.items()):
    label = district if count[district] == 1 else f"{district} ({state})"
    pts = [(a, b) for _, a, b in list_ if a is not None]
    mid = (statistics.median(p[0] for p in pts), statistics.median(p[1] for p in pts)) if pts else None
    seen = {}
    for name, lat, lng in list_:
        # positions far from the rest of the district are mistakes in the source: keep the name only
        if lat is not None and math.hypot(lat - mid[0], (lng - mid[1]) * math.cos(math.radians(lat))) * 111 > 120:
            lat = lng = None
        key = re.sub(r"[^a-z0-9]+", " ", name.lower()).strip()
        if key not in seen or (len(seen[key]) == 1 and lat is not None):
            seen[key] = [name] if lat is None else [name, round(lat, 4), round(lng, 4)]
    states[state][label] = sorted(seen.values(), key=lambda x: x[0].lower())

geo = root / "src/data/geo"
geo.mkdir(exist_ok=True)
slug = lambda s: re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
for state, districts in states.items():
    (geo / f"{slug(state)}.json").write_text(json.dumps(districts, separators=(",", ":")) + "\n")
order = sorted(states, key=lambda s: (s != "Tamil Nadu", s))
(geo / "states.json").write_text(json.dumps({s: sorted(states[s]) for s in order}, indent=1) + "\n")
(geo / "index.ts").write_text("// Made by scripts/build-geo.py. Post office areas of each state, loaded only when needed.\n"
    "export type GeoFile = Record<string, (string | number)[][]>;\n"
    "export const GEO: Record<string, () => Promise<{ default: unknown }>> = {\n"
    + "".join(f'  "{s}": () => import("./{slug(s)}.json"),\n' for s in order) + "};\n")
all_ = [d for s in order for d in sorted(states[s])]
missing = [d for d in old if d not in all_]
(root / "src/data/districts.json").write_text(json.dumps(all_, indent=1) + "\n")
print("states", len(states), "districts", len(all_), "areas", sum(len(v) for s in states.values() for v in s.values()), "old names missing", missing)
