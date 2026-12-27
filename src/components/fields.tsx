"use client";

import { useEffect, useState, type ChangeEvent, type FocusEvent, type FormEvent, type InputHTMLAttributes } from "react";
import { useApp } from "./AppProvider";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * App-style field checks: the browser's popup bubbles are hidden and the message is shown under the field.
 * The rules stay on the inputs (required, pattern...). `data-msg` gives a field its own message.
 * Spread the result on a <form>.
 */
export function useFieldErrors() {
  const { tr } = useApp();
  const mark = (el: Field) => {
    const box = el.closest("label");
    if (!box || !el.willValidate) return;
    if (el.validity.valid) box.removeAttribute("data-err");
    else box.setAttribute("data-err", el.validity.valueMissing ? tr.t("fRequired") : el.dataset.msg || el.title || tr.t("fInvalid"));
  };
  return {
    onInvalidCapture: (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const el = e.target as Field;
      mark(el);
      if (el === e.currentTarget.querySelector(":invalid")) {
        el.focus({ preventScroll: true });
        el.closest("label")?.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    },
    onBlur: (e: FocusEvent<HTMLFormElement>) => {
      const el = e.target as unknown as Field;
      if (el.willValidate && el.type !== "file") mark(el);
    },
    // Clears the message as soon as the value becomes right.
    onChange: (e: FormEvent<HTMLFormElement>) => {
      const el = e.target as Field;
      if (el.closest("label")?.hasAttribute("data-err")) mark(el);
    },
  };
}

/** A tap-to-add photo tile with a preview, in place of the browser's "Choose file" button. */
export function PhotoPick({ icon, title, file, ...input }: { icon: string; title: string; file?: File } & InputHTMLAttributes<HTMLInputElement> & { onChange: (e: ChangeEvent<HTMLInputElement>) => void }) {
  const { tr } = useApp();
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) return setUrl("");
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <label className={file ? "pick done" : "pick"}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" /> : <i aria-hidden="true">{icon}</i>}
      <span>
        <b>{title}</b>
        <small>{file ? "✓ " + tr.t(input.capture ? "fRetake" : "fChange") : tr.t(input.capture ? "fCamera" : "fAdd")}</small>
      </span>
      <input type="file" accept="image/*" {...input} />
    </label>
  );
}
