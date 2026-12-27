"use client";

import { useState } from "react";
import { useApp } from "./AppProvider";

const useNames = (district: string) => {
  const { areas } = useApp();
  return areas.filter((a) => a.district === district).map((a) => a.name).sort((a, b) => a.localeCompare(b));
};

/** The driver's home area (saved as "city"). "Other" lets them type a place that is not listed. */
export function DriverAreaField({ district, value, onChange }: { district: string; value: string; onChange: (v: string) => void }) {
  const { tr } = useApp();
  const names = useNames(district);
  const [other, setOther] = useState(false);
  const typing = !names.length || other || (!!value && !names.includes(value));
  return (
    <>
      {names.length > 0 && (
        <label>
          <span>{tr.t("areaMine")}</span>
          <select required value={typing ? "*" : value} onChange={(e) => { setOther(e.target.value === "*"); onChange(e.target.value === "*" ? "" : e.target.value); }}>
            <option value="">{tr.t("areaPick")}</option>
            {names.map((n) => <option key={n} value={n}>{n}</option>)}
            <option value="*">{tr.t("areaOther")}</option>
          </select>
        </label>
      )}
      {typing && (
        <label>
          <span>{tr.t("dCity")}</span>
          <input name="city" required minLength={2} maxLength={60} value={value} onChange={(e) => onChange(e.target.value)} />
        </label>
      )}
      {!typing && <input type="hidden" name="city" value={value} />}
    </>
  );
}
