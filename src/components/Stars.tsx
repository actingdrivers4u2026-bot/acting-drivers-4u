"use client";

import { useApp } from "./AppProvider";

export default function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { tr } = useApp();
  return (
    <div className="stars" role="radiogroup">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-pressed={value >= n} aria-label={tr.t("ratingStarsAria", { n })} onClick={() => onChange(n)}>
          ★
        </button>
      ))}
    </div>
  );
}
