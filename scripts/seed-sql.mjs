// Prints SQL that loads the JSON files in src/data into the Supabase `settings` table.
// Usage: npm run seed:sql   (then run supabase/seed.sql in the Supabase SQL editor)
import { readFileSync } from "node:fs";

const rd = (p) => JSON.parse(readFileSync(new URL(`../src/data/${p}`, import.meta.url), "utf8"));
const rows = {
  pricing: rd("pricing.json"),
  i18n_en: rd("i18n/en.json"),
  i18n_ta: rd("i18n/ta.json"),
  locations: rd("locations.json"),
};
const q = (s) => "'" + JSON.stringify(s).replaceAll("'", "''") + "'";
console.log("insert into settings (key, value) values");
console.log(
  Object.entries(rows).map(([k, v]) => `  ('${k}', ${q(v)}::jsonb)`).join(",\n"),
);
console.log("on conflict (key) do update set value = excluded.value, updated_at = now();");
