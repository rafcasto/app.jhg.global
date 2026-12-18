"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { RequireAuth } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Markdown } from "@/components/markdown";
import { CopyButton, ErrorNote } from "@/components/ui";
import { useRelativeTime, useT, type MessageKey } from "@/i18n";
import { columnOf } from "@/lib/journey";
import { runAiTask, useInsight, useJobs } from "@/lib/client/data";

function InsightCard({ task, min, have, input }: { task: "patterns" | "upskill" | "training" | "project"; min?: number; have: number; input?: boolean }) {
  const { user } = useAuth();
  const { t } = useT();
  const rel = useRelativeTime();
  const insight = useInsight(user?.uid, task);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = min !== undefined && have < min;
  return (
    <section className="card space-y-3">
      <div>
        <h2 className="font-semibold">{t(`learn.${task}.title` as MessageKey)}</h2>
        <p className="text-sm text-stone-600">{t(`learn.${task}.desc` as MessageKey)}</p>
      </div>
      {locked ? (
        <p className="text-sm text-stone-500">{t("learn.needMore", { n: min!, have })}</p>
      ) : (
        <form className="space-y-2" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setError(null);
          try { await runAiTask(task, { input: input ? { [task === "training" ? "course" : "project"]: text } : {} }); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
        }}>
          {input && <textarea className="field" rows={3} required minLength={10} placeholder={t(`learn.${task}.input` as MessageKey)} value={text} onChange={(e) => setText(e.target.value)} />}
          <ErrorNote>{error}</ErrorNote>
          <button className="btn-primary" disabled={busy}>{busy ? t("app.working") : insight ? t("app.regenerate") : t("learn.run")}</button>
        </form>
      )}
      {insight && (
        <div className="border-t border-stone-100 pt-3">
          <div className="mb-2 flex items-center justify-between text-xs text-stone-500">
            <span>{t("learn.lastRun", { when: rel(insight.createdAt?.toDate()) })}</span>
            <CopyButton text={insight.content} />
          </div>
          <Markdown>{insight.content}</Markdown>
        </div>
      )}
    </section>
  );
}

/** career-ops `calibrate`, computed locally: do you follow the scores? */
function Calibration() {
  const { user } = useAuth();
  const { t } = useT();
  const jobs = useJobs(user?.uid);
  const stats = useMemo(() => {
    const all = (jobs ?? []).filter((j) => j.kind !== "gambit");
    const groups: Record<string, number[]> = {};
    for (const j of all) (groups[j.status] ??= []).push(j.global_score);
    const applied = all.filter((j) => columnOf(j.status) !== "decide" && !["Discarded", "Skip"].includes(j.status));
    const below = applied.filter((j) => j.global_score < 4).length;
    return { groups, applied: applied.length, belowPct: applied.length ? Math.round((below / applied.length) * 100) : 0 };
  }, [jobs]);
  return (
    <section className="card space-y-3">
      <div>
        <h2 className="font-semibold">{t("learn.calibration.title")}</h2>
        <p className="text-sm text-stone-600">{t("learn.calibration.desc")}</p>
      </div>
      {stats.applied === 0 ? (
        <p className="text-sm text-stone-500">{t("learn.calibration.none")}</p>
      ) : (
        <>
          <p className="text-sm font-medium">{t("learn.calibration.below", { pct: stats.belowPct })}</p>
          <h3 className="text-xs font-semibold uppercase text-stone-500">{t("learn.calibration.byOutcome")}</h3>
          <ul className="space-y-1.5 text-sm">
            {Object.entries(stats.groups).map(([status, scores]) => {
              const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
              return (
                <li key={status} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3">
                  <span>{status} <span className="text-xs text-stone-400">({scores.length})</span></span>
                  <span className="h-2 rounded bg-stone-100"><span className="block h-2 rounded bg-stone-800" style={{ width: `${(avg / 5) * 100}%` }} /></span>
                  <span className="tabular-nums">{avg.toFixed(1)}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function Learn() {
  const { user } = useAuth();
  const { t } = useT();
  const jobs = useJobs(user?.uid);
  const n = (jobs ?? []).filter((j) => j.kind !== "gambit").length;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("learn.title")}</h1>
        <p className="mt-1 text-stone-600">{t("learn.subtitle")}</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <InsightCard task="patterns" min={5} have={n} />
        <InsightCard task="upskill" min={3} have={n} />
        <Calibration />
        <section className="card space-y-2">
          <h2 className="font-semibold">{t("learn.titles.title")}</h2>
          <p className="text-sm text-stone-600">{t("learn.titles.desc")}</p>
          <Link href="/setup#titles" className="btn-ghost border border-stone-300">{t("learn.titles.cta")}</Link>
        </section>
        <InsightCard task="training" have={n} input />
        <InsightCard task="project" have={n} input />
      </div>
    </div>
  );
}

export default function LearnPage() {
  return (
    <RequireAuth>
      <Learn />
    </RequireAuth>
  );
}
