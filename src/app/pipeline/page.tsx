"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { RequireAuth } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { ScoreBadge } from "@/components/score-badge";
import { StatusSelect } from "@/components/status-select";
import { Badge } from "@/components/ui";
import { useRelativeTime, useT } from "@/i18n";
import { BOARD_COLUMNS, columnOf, followUpDue, type BoardColumn } from "@/lib/journey";
import { useJobs, type Job } from "@/lib/client/data";

function FollowUpBadge({ job }: { job: Job }) {
  const { t } = useT();
  const due = followUpDue(job.status, job.statusChangedAt?.toDate() ?? null, job.followups ?? 0);
  return due !== null && due <= 0 ? <Badge tone="amber">{t("pipeline.followUp")}</Badge> : null;
}

function Card({ job }: { job: Job }) {
  return (
    <li className="rounded-lg border border-stone-200 bg-white p-3 shadow-sm">
      <Link href={`/jobs/${job.id}`} className="block font-medium leading-snug hover:underline">{job.role}</Link>
      <p className="text-xs text-stone-500">{job.company}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <ScoreBadge score={job.global_score} band={job.band} pitch={job.kind === "gambit"} />
        <FollowUpBadge job={job} />
      </div>
      <div className="mt-2"><StatusSelect job={job} /></div>
    </li>
  );
}

function Pipeline() {
  const { user } = useAuth();
  const { t } = useT();
  const rel = useRelativeTime();
  const params = useSearchParams();
  const focus = params.get("stage") as BoardColumn | null;
  const jobs = useJobs(user?.uid);
  const [view, setView] = useState<"board" | "table">("board");
  const [hideClosed, setHideClosed] = useState(true);

  const grouped = useMemo(() => {
    const g: Record<BoardColumn, Job[]> = { decide: [], apply: [], interview: [], closed: [] };
    for (const j of jobs ?? []) g[columnOf(j.status)].push(j);
    g.decide.sort((a, b) => b.global_score - a.global_score);
    return g;
  }, [jobs]);

  if (jobs === null) return <p className="text-sm text-stone-500">{t("app.loading")}</p>;
  if (jobs.length === 0)
    return (
      <div className="card mx-auto max-w-md text-center">
        <p className="mb-4">{t("pipeline.empty")}</p>
        <Link href="/decide" className="btn-primary">{t("pipeline.checkFirst")}</Link>
      </div>
    );

  const applied = jobs.filter((j) => !["Evaluated", "Discarded", "Skip"].includes(j.status)).length;
  const columns = BOARD_COLUMNS.filter((c) => !(hideClosed && c.id === "closed"));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("pipeline.title")}</h1>
          <p className="text-sm text-stone-600">{t("pipeline.summary", { n: jobs.length, applied })}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-lg bg-stone-200/70 p-1 text-sm">
            {(["board", "table"] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} className={`rounded-md px-3 py-1 ${view === v ? "bg-white font-semibold shadow-sm" : "text-stone-600"}`}>{t(`pipeline.${v}`)}</button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-stone-600">
            <input type="checkbox" checked={hideClosed} onChange={(e) => setHideClosed(e.target.checked)} /> {t("pipeline.hideClosed")}
          </label>
          <Link href="/decide" className="btn-primary">{t("pipeline.addJob")}</Link>
        </div>
      </div>

      {view === "board" ? (
        <div className={`grid gap-4 ${columns.length === 4 ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
          {columns.map((c) => (
            <section key={c.id} className={`rounded-xl p-3 ${focus === c.id ? "bg-stone-200 ring-2 ring-stone-900/20" : "bg-stone-100"}`}>
              <h2 className="mb-2 flex items-center justify-between text-sm font-semibold">
                {t(`pipeline.columns.${c.id}`)} <span className="text-stone-500">{grouped[c.id].length}</span>
              </h2>
              <ul className="space-y-2">{grouped[c.id].map((j) => <Card key={j.id} job={j} />)}</ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
              <tr><th className="px-4 py-2">{t("pipeline.role")}</th><th className="px-4 py-2">{t("pipeline.score")}</th><th className="px-4 py-2">{t("pipeline.status")}</th><th className="px-4 py-2">{t("pipeline.checked")}</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {jobs.filter((j) => !(hideClosed && columnOf(j.status) === "closed")).map((j) => (
                <tr key={j.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3">
                    <Link href={`/jobs/${j.id}`} className="font-medium hover:underline">{j.role}</Link>
                    <div className="text-xs text-stone-500">{j.company}</div>
                  </td>
                  <td className="px-4 py-3"><ScoreBadge score={j.global_score} band={j.band} pitch={j.kind === "gambit"} /> <FollowUpBadge job={j} /></td>
                  <td className="px-4 py-3"><StatusSelect job={j} /></td>
                  <td className="px-4 py-3 text-stone-500">{rel(j.createdAt?.toDate())}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function PipelinePage() {
  return (
    <RequireAuth>
      <Suspense fallback={null}>
        <Pipeline />
      </Suspense>
    </RequireAuth>
  );
}
