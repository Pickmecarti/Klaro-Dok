import { useEffect, useRef } from "react";

import { locale, translate } from "@/lib/klaro/i18n";
import { useKlaro } from "@/lib/klaro/store";
import { cn } from "@/lib/utils";

export function useT() {
  const lang = useKlaro()?.lang ?? "en";
  return {
    lang,
    t: (key) => translate(lang, key),
    time: (hhmm) =>
      new Date(`2000-01-01T${hhmm}`).toLocaleTimeString("en-PH", {
        hour: "numeric",
        minute: "2-digit",
      }),
    day: (date) =>
      new Date(`${date}T00:00`).toLocaleDateString(locale(lang), {
        weekday: "long",
        month: "long",
        day: "numeric",
      }),
  };
}

const variants = {
  primary: "bg-primary text-primary-foreground",
  secondary: "border-2 border-primary bg-card text-primary",
  quiet: "text-foreground underline underline-offset-4",
};

export const buttonClass = (variant = "primary") =>
  cn(
    "flex min-h-16 w-full cursor-pointer items-center justify-center gap-3 rounded-2xl px-5 py-3 text-center text-xl font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ring active:opacity-80 disabled:opacity-60",
    variants[variant],
  );

export function Big({ variant, className, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(buttonClass(variant), className)}
    />
  );
}

export function Card({ className, children }) {
  return (
    <div className={cn("klaro-card space-y-3 rounded-3xl border bg-card p-5", className)}>
      {children}
    </div>
  );
}

export const inputClass =
  "min-h-14 w-full rounded-xl border-2 border-input bg-card px-4 text-xl text-foreground focus-visible:outline-4 focus-visible:outline-ring";

export function Field({ label, ...props }) {
  return (
    <label className="block space-y-1 text-lg font-bold">
      <span>{label}</span>
      <input {...props} className={cn(inputClass, "font-normal")} />
    </label>
  );
}

export function Title({ children }) {
  return (
    <h1 className="font-display text-4xl leading-tight text-primary">
      {children}
    </h1>
  );
}

export function Modal({ children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => e.preventDefault()}
      className="m-auto max-h-[92dvh] w-[min(92vw,26rem)] space-y-4 overflow-y-auto rounded-3xl bg-card p-6 text-foreground backdrop:bg-foreground/70"
    >
      {children}
    </dialog>
  );
}
