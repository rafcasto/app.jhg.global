"use client";
import { createContext, useCallback, useContext } from "react";
import { en } from "./en";

/** Shape every language file must match (values are strings or string arrays). */
type Widen<T> = T extends string ? string : T extends readonly string[] ? readonly string[] : { [K in keyof T]: Widen<T[K]> };
export type Messages = Widen<typeof en>;

const LOCALES: Record<string, Messages> = { en };
export const SUPPORTED_LOCALES = Object.keys(LOCALES);

type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : T[K] extends readonly string[] ? never : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
export type MessageKey = Leaves<typeof en>;

function lookup(messages: Messages, key: string): unknown {
  return key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], messages);
}

export function format(template: string, vars?: Record<string, string | number>) {
  return vars ? template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : template;
}

const LocaleContext = createContext("en");
export const LocaleProvider = LocaleContext.Provider;

export function useT() {
  const locale = useContext(LocaleContext);
  const messages = LOCALES[locale] ?? en;
  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => {
      const v = lookup(messages, key) ?? lookup(en, key);
      return typeof v === "string" ? format(v, vars) : key;
    },
    [messages],
  );
  /** For non-leaf lookups (arrays, maps keyed by data). */
  const m = messages;
  return { t, m, locale };
}

/** Relative time ("3 days ago") in the current locale. */
export function useRelativeTime() {
  const { locale } = useT();
  return useCallback(
    (d: Date | null | undefined) => {
      if (!d) return "";
      const diff = (d.getTime() - Date.now()) / 1000;
      const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
      const abs = Math.abs(diff);
      if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
      if (abs < 86_400) return rtf.format(Math.round(diff / 3600), "hour");
      if (abs < 86_400 * 45) return rtf.format(Math.round(diff / 86_400), "day");
      return rtf.format(Math.round(diff / (86_400 * 30)), "month");
    },
    [locale],
  );
}

/** "in 3 days" / "tomorrow" from a day offset, in the current locale. */
export function useRelativeDays() {
  const { locale } = useT();
  return useCallback((days: number) => new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day"), [locale]);
}
