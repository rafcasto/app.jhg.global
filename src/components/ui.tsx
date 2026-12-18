"use client";
import { useState } from "react";
import { useT } from "@/i18n";

export function CopyButton({ text, className = "" }: { text: string; className?: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`btn-ghost px-2.5 py-1 text-xs ${className}`}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? t("app.copied") : t("app.copy")}
    </button>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-stone-200">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm ${value === tab.id ? "border-stone-900 font-semibold text-stone-900" : "border-transparent text-stone-500 hover:text-stone-900"}`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return children ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{children}</p> : null;
}

export function Badge({ children, tone = "stone", title }: { children: React.ReactNode; tone?: "stone" | "amber" | "rose" | "emerald" | "sky"; title?: string }) {
  const tones = {
    stone: "bg-stone-100 text-stone-700",
    amber: "bg-amber-100 text-amber-900",
    rose: "bg-rose-100 text-rose-900",
    emerald: "bg-emerald-100 text-emerald-900",
    sky: "bg-sky-100 text-sky-900",
  };
  return (
    <span title={title} className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function download(filename: string, content: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
