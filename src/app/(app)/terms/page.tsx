"use client";

import { useApp } from "@/components/AppProvider";

export default function Terms() {
  const { tr } = useApp();
  return (
    <div className="wrap">
      <div className="card">
        <ol className="list">
          {tr.list("terms").map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}
