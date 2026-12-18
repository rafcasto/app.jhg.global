"use client";
import { BAND_COPY, type Band } from "@/lib/evaluation";
import { useT } from "@/i18n";

const TONES: Record<string, string> = {
  emerald: "bg-emerald-100 text-emerald-900 ring-emerald-300",
  green: "bg-green-100 text-green-900 ring-green-300",
  amber: "bg-amber-100 text-amber-900 ring-amber-300",
  rose: "bg-rose-100 text-rose-900 ring-rose-300",
  sky: "bg-sky-100 text-sky-900 ring-sky-300",
};

export function ScoreBadge({ score, band, size = "sm", pitch }: { score: number; band: Band; size?: "sm" | "lg"; pitch?: boolean }) {
  const { t, m } = useT();
  const copy = BAND_COPY[band];
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full ring-1 ${TONES[pitch ? "sky" : copy.tone]} ${size === "lg" ? "px-4 py-2 text-lg" : "px-2.5 py-0.5 text-xs"}`}>
      <b className="tabular-nums">{score.toFixed(1)}</b>
      <span className="font-medium">{pitch ? t("pipeline.pitch") : m.bands[band].label}</span>
    </span>
  );
}
