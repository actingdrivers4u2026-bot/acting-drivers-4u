// Driver registration: validation and image checks. Pure functions, covered by tests.

export const LANGUAGES = ["Tamil", "English", "Hindi", "Malayalam", "Telugu", "Kannada"] as const;
export const GEARS = ["Manual", "Automatic"] as const;

export interface DriverInput {
  name: string;
  dob: string;
  gender: "Man" | "Woman";
  address: string;
  district: string;
  city: string;
  pincode: string;
  licenceNo: string;
  licenceExpiry: string;
  aadhaarLast4: string;
  experienceYears: number;
  hillExperienced: boolean;
  languages: string[];
  gears: string[];
  emergencyMobile: string;
}

export type DriverCheck = { ok: true; value: DriverInput } | { ok: false; error: string };

const clean = (s: unknown, max: number) =>
  typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));

export function ageOn(dob: string, today: string): number {
  const [y, m, d] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

/** `f` holds plain form values; list fields are arrays. `today` is YYYY-MM-DD in India time. */
export function parseDriver(f: Record<string, unknown>, today: string, ownMobile: string, districts?: string[]): DriverCheck {
  const bad = (error: string): DriverCheck => ({ ok: false, error });
  const name = clean(f.name, 60);
  if (name.length < 2) return bad("INVALID_NAME");
  const dob = clean(f.dob, 20);
  if (!isDate(dob)) return bad("INVALID_DOB");
  const age = ageOn(dob, today);
  if (age < 21 || age > 70) return bad("INVALID_AGE");
  if (f.gender !== "Man" && f.gender !== "Woman") return bad("INVALID_GENDER");
  const address = clean(f.address, 200);
  const city = clean(f.city, 60);
  if (address.length < 5 || city.length < 2) return bad("INVALID_ADDRESS");
  const district = clean(f.district, 41);
  if (districts && !districts.includes(district)) return bad("INVALID_DISTRICT");
  const pincode = clean(f.pincode, 20);
  if (!/^[1-9]\d{5}$/.test(pincode)) return bad("INVALID_PINCODE");
  const licenceNo = clean(f.licenceNo, 24).replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z]{2}[0-9A-Z]{11,14}$/.test(licenceNo)) return bad("INVALID_LICENCE");
  const licenceExpiry = clean(f.licenceExpiry, 20);
  if (!isDate(licenceExpiry) || licenceExpiry <= today) return bad("LICENCE_EXPIRED");
  const aadhaarLast4 = clean(f.aadhaarLast4, 20);
  if (!/^\d{4}$/.test(aadhaarLast4)) return bad("INVALID_AADHAAR");
  const experienceYears = Number(f.experienceYears);
  if (!Number.isInteger(experienceYears) || experienceYears < 0 || experienceYears > 50) return bad("INVALID_EXPERIENCE");
  const languages = Array.isArray(f.languages) ? [...new Set(f.languages.filter((x): x is string => (LANGUAGES as readonly string[]).includes(x as string)))] : [];
  if (languages.length === 0) return bad("INVALID_LANGUAGES");
  const gears = Array.isArray(f.gears) ? [...new Set(f.gears.filter((x): x is string => (GEARS as readonly string[]).includes(x as string)))] : [];
  if (gears.length === 0) return bad("INVALID_GEARS");
  const emergencyMobile = clean(f.emergencyMobile, 20);
  if (!/^[6-9]\d{9}$/.test(emergencyMobile) || emergencyMobile === ownMobile) return bad("INVALID_EMERGENCY");
  if (f.consent !== true) return bad("CONSENT_REQUIRED");
  return {
    ok: true,
    value: {
      name, dob, gender: f.gender, address, district, city, pincode, licenceNo, licenceExpiry, aadhaarLast4,
      experienceYears, hillExperienced: f.hillExperienced === true, languages, gears, emergencyMobile,
    },
  };
}

export const MAX_IMAGE_BYTES = 1_500_000;

/** Looks at the first bytes, not the file name or the type the browser claims. */
export function sniffImage(b: Uint8Array): { mime: string; ext: string } | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { mime: "image/png", ext: "png" };
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP")
    return { mime: "image/webp", ext: "webp" };
  return null;
}

/**
 * What an approved driver may change without a new verification: contact details and skills.
 * Name, date of birth, licence, Aadhaar and photos were checked by the team, so they are not included.
 */
export function parseDriverContact(f: Record<string, unknown>, ownMobile: string, districts?: string[]) {
  const bad = (error: string) => ({ ok: false as const, error });
  const address = clean(f.address, 200);
  const city = clean(f.city, 60);
  if (address.length < 5 || city.length < 2) return bad("INVALID_ADDRESS");
  const district = clean(f.district, 41);
  if (districts && !districts.includes(district)) return bad("INVALID_DISTRICT");
  const pincode = clean(f.pincode, 20);
  if (!/^[1-9]\d{5}$/.test(pincode)) return bad("INVALID_PINCODE");
  const pick = (v: unknown, from: readonly string[]) => (Array.isArray(v) ? from.filter((x) => v.includes(x)) : []);
  const languages = pick(f.languages, LANGUAGES);
  if (languages.length === 0) return bad("INVALID_LANGUAGES");
  const gears = pick(f.gears, GEARS);
  if (gears.length === 0) return bad("INVALID_GEARS");
  const emergency = clean(f.emergencyMobile, 20);
  if (!/^[6-9]\d{9}$/.test(emergency) || emergency === ownMobile) return bad("INVALID_EMERGENCY");
  const experience = Number(f.experienceYears ?? 0);
  if (!Number.isInteger(experience) || experience < 0 || experience > 50) return bad("INVALID_EXPERIENCE");
  return {
    ok: true as const,
    value: { ...(f.experienceYears === undefined || f.experienceYears === null ? {} : { experience_years: experience }), address, city, district, pincode, languages, gears, hill_experienced: f.hillExperienced === true, emergency_mobile: emergency },
  };
}

/** A registered driver may change their own photo and contact details unless the account is suspended or rejected. */
export const SELF_EDIT_STATUSES = ["approved", "pending", "needs_update", "hold"];
