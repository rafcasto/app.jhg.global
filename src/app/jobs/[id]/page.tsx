"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AiTool, type Field } from "@/components/ai-tool";
import { RequireAuth } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { ScoreBadge } from "@/components/score-badge";
import { StatusSelect } from "@/components/status-select";
import { Badge, download, ErrorNote, Tabs } from "@/components/ui";
import { useRelativeDays, useRelativeTime, useT, type MessageKey } from "@/i18n";
import { cvToLatex, cvToMarkdown } from "@/lib/cv";
import { followUpDue } from "@/lib/journey";
import { deleteJob, markFollowupSent, runAiTask, saveNotes, setStatus, useJob, type Artifact, type Job } from "@/lib/client/data";
import { track } from "@/lib/client/track";

type Tab = "verdict" | "apply" | "interview" | "track" | "pitch";

const MATCH_STYLE = { strong: "text-emerald-700", partial: "text-amber-700", gap: "text-rose-700" } as const;
const EVIDENCE_TONE = { supported: "emerald", partial: "amber", unknown: "stone" } as const;

function Verdict({ job }: { job: Job }) {
  const { t, m } = useT();
  const [feedback, setFeedback] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      <section className="card">
        <h2 className="font-semibold">{m.bands[job.band].advice}</h2>
        <p className="mt-2 text-stone-700">{job.verdict_summary}</p>
        {job.hard_stop && <p className="mt-3"><ErrorNote>{t("job.dealbreaker", { d: job.hard_stop })}</ErrorNote></p>}
        {job.posting_legitimacy !== "looks_legit" && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {job.posting_legitimacy === "suspicious" ? t("job.suspicious") : t("job.concerns")}
          </p>
        )}
        <div className="mt-4 flex items-center gap-2 border-t border-stone-100 pt-4 text-sm">
          {feedback ? (
            <span className="text-stone-500">{t("job.thanks")}</span>
          ) : (
            <>
              <span className="text-stone-600">{t("job.gutCheck")}</span>
              {(["agree", "disagree"] as const).map((v) => (
                <button key={v} className="btn-ghost px-3 py-1" onClick={() => { setFeedback(v); track("verdict_feedback", { value: v, band: job.band, score: job.global_score }); }}>
                  {v === "agree" ? t("job.yes") : t("job.no")}
                </button>
              ))}
            </>
          )}
        </div>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">{t("job.breakdown")}</h2>
        <ul className="divide-y divide-stone-100">
          {job.dimensions.map((d) => (
            <li key={d.id} className="grid grid-cols-[9rem_2.5rem_1fr] items-baseline gap-3 py-2 text-sm">
              <span className="font-medium">{m.dimensions[d.id]}</span>
              <span className="tabular-nums">{d.score ?? "—"}</span>
              <span className="text-stone-600"><Badge tone={EVIDENCE_TONE[d.evidence]}>{d.evidence}</Badge> {d.note}</span>
            </li>
          ))}
        </ul>
        {job.confidence_gaps.length > 0 && <p className="mt-3 text-xs text-stone-500">{t("job.couldChange", { list: job.confidence_gaps.join(" · ") })}</p>}
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">{t("job.requirements")}</h2>
        <ul className="space-y-3 text-sm">
          {job.requirements.map((r, i) => (
            <li key={i}>
              <div className="flex gap-2">
                <span className={`font-semibold ${MATCH_STYLE[r.match]}`}>{r.match === "strong" ? "✓" : r.match === "partial" ? "~" : "✗"}</span>
                <span className="font-medium">{r.requirement}</span>
                {r.importance === "must" && <span className="text-xs text-stone-500">{t("job.mustHave")}</span>}
              </div>
              <p className="ml-5 text-stone-600">{r.cv_evidence}</p>
            </li>
          ))}
        </ul>
      </section>

      {job.gaps.length > 0 && (
        <section className="card">
          <h2 className="mb-3 font-semibold">{t("job.gaps")}</h2>
          <ul className="space-y-2 text-sm">{job.gaps.map((g, i) => <li key={i}><b>{g.gap}.</b> <span className="text-stone-600">{g.mitigation}</span></li>)}</ul>
        </section>
      )}

      {job.red_flags.length > 0 && (
        <section className="card">
          <h2 className="mb-3 font-semibold">{t("job.redFlags")}</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-stone-700">{job.red_flags.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </section>
      )}

      <AiTool task="deep" jobId={job.id} web title={t("job.tools.deep.title")} desc={t("job.tools.deep.desc")} />

      <details className="card text-sm">
        <summary className="cursor-pointer font-semibold">{t("job.jd")}</summary>
        <pre className="mt-3 whitespace-pre-wrap font-sans text-stone-600">{job.jobText}</pre>
      </details>
    </div>
  );
}

function CvResult({ a, job }: { a: Artifact; job: Job }) {
  const { t } = useT();
  if (a.kind !== "cv") return null;
  const slug = `${job.company}-${job.role}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);
  const { unverifiedNumbers, bannedPhrases } = a.check;
  return (
    <div className="space-y-3 text-sm">
      {unverifiedNumbers.length > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">{t("job.cv.unverified", { list: unverifiedNumbers.join(", ") })}</p>}
      {bannedPhrases.length > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">{t("job.cv.banned", { list: bannedPhrases.join(", ") })}</p>}
      {!unverifiedNumbers.length && !bannedPhrases.length && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">{t("job.cv.clean")}</p>}
      <div className="flex flex-wrap gap-1.5">
        <span className="text-xs text-stone-500">{t("job.cv.covered")}:</span>
        {a.cv.keywords_used.map((k) => <Badge key={k} tone="emerald">{k}</Badge>)}
      </div>
      {a.cv.keywords_missing.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <span className="text-xs text-stone-500">{t("job.cv.missing")}:</span>
          {a.cv.keywords_missing.map((k) => <Badge key={k}>{k}</Badge>)}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Link className="btn-primary" href={`/jobs/${job.id}/cv`} target="_blank">{t("job.cv.pdf")}</Link>
        <button className="btn-ghost border border-stone-300" onClick={() => download(`cv-${slug}.md`, cvToMarkdown(a.cv), "text/markdown")}>{t("job.cv.md")}</button>
        <button className="btn-ghost border border-stone-300" onClick={() => download(`cv-${slug}.tex`, cvToLatex(a.cv), "application/x-tex")}>{t("job.cv.tex")}</button>
      </div>
      <details>
        <summary className="cursor-pointer text-stone-600">Preview</summary>
        <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-stone-50 p-3 font-sans text-xs">{cvToMarkdown(a.cv)}</pre>
      </details>
    </div>
  );
}

function ApplyKit({ job }: { job: Job }) {
  const { t } = useT();
  const targetOptions = (["hiring_manager", "recruiter", "peer_referral"] as const).map((v) => ({ value: v, label: t(`job.inputs.targets.${v}`) }));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-stone-100 px-4 py-3 text-sm">
        <span>{job.global_score < 4 && job.kind !== "gambit" ? t("job.belowBar") : t("job.applyHint")}</span>
        {job.status === "Evaluated" && <button className="btn-primary" onClick={() => setStatus(job, "Applied")}>{t("job.markApplied")}</button>}
      </div>
      <AiTool task="tailored_cv" jobId={job.id} title={t("job.tools.tailored_cv.title")} desc={t("job.tools.tailored_cv.desc")} render={(a) => <CvResult a={a} job={job} />} />
      <AiTool task="cover_letter" jobId={job.id} title={t("job.tools.cover_letter.title")} desc={t("job.tools.cover_letter.desc")}
        fields={[{ name: "notes", label: t("job.inputs.notes"), type: "textarea", rows: 2 }]} />
      <AiTool task="answers" jobId={job.id} title={t("job.tools.answers.title")} desc={t("job.tools.answers.desc")}
        fields={[{ name: "questions", label: t("job.inputs.questions"), type: "textarea", required: true, rows: 6 }]} />
      <AiTool task="outreach" jobId={job.id} title={t("job.tools.outreach.title")} desc={t("job.tools.outreach.desc")}
        fields={[{ name: "target", label: t("job.inputs.target"), type: "select", options: targetOptions }, { name: "name", label: t("job.inputs.name"), type: "text" }] as Field[]} />
      {job.kind !== "gambit" && <AiTool task="ats_check" jobId={job.id} title={t("job.tools.ats_check.title")} desc={t("job.tools.ats_check.desc")} />}
    </div>
  );
}

function InterviewOffer({ job }: { job: Job }) {
  const { t } = useT();
  return (
    <div className="space-y-5">
      <AiTool task="interview_prep" jobId={job.id} web title={t("job.tools.interview_prep.title")} desc={t("job.tools.interview_prep.desc")}
        fields={[{ name: "round", label: t("job.inputs.round"), type: "text" }]} />
      <p className="text-sm"><Link href="/stories" className="underline">{t("nav.stories")} →</Link></p>
      <AiTool task="debrief" jobId={job.id} title={t("job.tools.debrief.title")} desc={t("job.tools.debrief.desc")}
        fields={[{ name: "notes", label: t("job.inputs.interviewNotes"), type: "textarea", required: true, rows: 8 }]} />
      <AiTool task="offer_review" jobId={job.id} title={t("job.tools.offer_review.title")} desc={t("job.tools.offer_review.desc")}
        fields={[{ name: "offer", label: t("job.inputs.offer"), type: "textarea", required: true, rows: 8 }]} />
      <AiTool task="negotiation" jobId={job.id} title={t("job.tools.negotiation.title")} desc={t("job.tools.negotiation.desc")}
        fields={[
          { name: "offer", label: t("job.inputs.offerSummary"), type: "textarea", required: true, rows: 3 },
          { name: "competing", label: t("job.inputs.competing"), type: "textarea", rows: 2 },
          { name: "priorities", label: t("job.inputs.priorities"), type: "text" },
        ]} />
    </div>
  );
}

function Track({ job }: { job: Job }) {
  const { t } = useT();
  const relDays = useRelativeDays();
  const [notes, setNotes] = useState(job.notes ?? "");
  const [saved, setSaved] = useState(false);
  const due = followUpDue(job.status, job.statusChangedAt?.toDate() ?? null, job.followups ?? 0);
  return (
    <div className="space-y-5">
      <section className="card space-y-3">
        <div className="flex items-center gap-3">
          <span className="label mb-0">{t("job.track.status")}</span>
          <StatusSelect job={job} />
        </div>
        <p className="text-sm">
          {due === null ? t("job.track.noFollowUp") : due > 0 ? t("job.track.followUpDue", { when: relDays(due) }) : t("job.track.followUpOverdue", { n: -due })}
        </p>
        {due !== null && (
          <div className="flex items-center gap-3 text-sm">
            <button className="btn-ghost border border-stone-300" onClick={() => markFollowupSent(job)}>{t("job.track.markSent")}</button>
            <span className="text-stone-500">{t("job.track.sentCount", { n: job.followups ?? 0 })}</span>
          </div>
        )}
      </section>
      {due !== null && (
        <AiTool task="followup" jobId={job.id} title={t("job.tools.followup.title")} desc={t("job.tools.followup.desc")}
          fields={[{ name: "context", label: t("job.inputs.context"), type: "text" }]} />
      )}
      <section className="card space-y-2">
        <label className="label" htmlFor="notes">{t("job.track.notes")}</label>
        <textarea id="notes" className="field" rows={6} placeholder={t("job.track.notesPh")} value={notes}
          onChange={(e) => { setNotes(e.target.value); setSaved(false); }} />
        <button className="btn-primary" onClick={async () => { await saveNotes(job.id, notes); setSaved(true); }}>{saved ? t("app.saved") : t("app.save")}</button>
      </section>
    </div>
  );
}

function JobView() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const { user } = useAuth();
  const { t } = useT();
  const rel = useRelativeTime();
  const router = useRouter();
  const job = useJob(user?.uid, id);
  const [tab, setTab] = useState<Tab>((search.get("tab") as Tab) ?? "verdict");
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (job) track("report_viewed", { band: job.band, kind: job.kind ?? "eval" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id]);

  if (job === undefined) return <p className="text-sm text-stone-500">{t("app.loading")}</p>;
  if (job === null) return <p>Not found. <Link className="underline" href="/pipeline">{t("job.back")}</Link></p>;

  const isPitch = job.kind === "gambit";
  const effectiveTab = isPitch && tab === "verdict" ? "pitch" : tab;
  const tabs: { id: Tab; label: string }[] = [
    isPitch ? { id: "pitch", label: t("job.tabs.pitch") } : { id: "verdict", label: t("job.tabs.verdict") },
    { id: "apply", label: t("job.tabs.apply") },
    { id: "interview", label: t("job.tabs.interview") },
    { id: "track", label: t("job.tabs.track") },
  ];

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-3">
        <Link href="/pipeline" className="text-sm text-stone-500 hover:text-stone-900">{t("job.back")}</Link>
        <h1 className="text-3xl font-bold tracking-tight">{job.role}</h1>
        <p className="text-stone-600">
          {job.company}{job.location && ` · ${job.location}`}
          {job.jobUrl && <> · <a className="underline" href={job.jobUrl} target="_blank" rel="noreferrer">{t("job.original")}</a></>}
          {job.createdAt && <span className="text-stone-400"> · {rel(job.createdAt.toDate())}</span>}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <ScoreBadge score={job.global_score} band={job.band} size="lg" pitch={isPitch} />
          <StatusSelect job={job} />
          {!isPitch && <span className="text-xs text-stone-500">{t("job.confidence", { c: job.confidence })}</span>}
          {!isPitch && (
            <button className="text-xs text-stone-500 underline disabled:no-underline" disabled={checking}
              onClick={async () => { setChecking(true); await runAiTask("liveness", { jobId: job.id }).catch(() => {}); setChecking(false); }}>
              {job.live === true ? <Badge tone="emerald">{t("job.live.open")}</Badge> : job.live === false ? <Badge tone="rose">{t("job.live.closed")}</Badge> : checking ? t("app.working") : t("job.live.check")}
            </button>
          )}
        </div>
      </header>

      <Tabs<Tab> tabs={tabs} value={effectiveTab} onChange={(v) => { setTab(v); track("job_tab", { tab: v }); }} />

      {effectiveTab === "verdict" && <Verdict job={job} />}
      {effectiveTab === "pitch" && <AiTool task="gambit" jobId={job.id} title={t("job.tools.gambit.title")} desc={t("job.tools.gambit.desc")} readOnly />}
      {effectiveTab === "apply" && <ApplyKit job={job} />}
      {effectiveTab === "interview" && <InterviewOffer job={job} />}
      {effectiveTab === "track" && <Track job={job} />}

      <button className="text-sm text-rose-700 hover:underline" onClick={async () => {
        if (!confirm(t("job.deleteConfirm"))) return;
        await deleteJob(job.id);
        router.push("/pipeline");
      }}>{t("job.deleteJob")}</button>
    </article>
  );
}

export default function JobPage() {
  const { t } = useT();
  return (
    <RequireAuth>
      <Suspense fallback={<p className="text-sm text-stone-500">{t("app.loading" as MessageKey)}</p>}>
        <JobView />
      </Suspense>
    </RequireAuth>
  );
}
