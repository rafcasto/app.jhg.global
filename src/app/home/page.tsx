"use client";
import Link from "next/link";
import { useMemo } from "react";
import { RequireAuth } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { useT, type MessageKey } from "@/i18n";
import { columnOf, followUpDue, STAGE_HREF, STAGES, type Stage } from "@/lib/journey";
import { useCompanies, useInbox, useJobs, useLastScan, useStories, type Job } from "@/lib/client/data";

type Action = { key: string; text: string; href: string; priority: number };

function Home() {
  const { user, profile } = useAuth();
  const { t } = useT();
  const uid = user?.uid;
  const jobs = useJobs(uid);
  const inbox = useInbox(uid);
  const stories = useStories(uid);
  const companies = useCompanies(uid);
  const lastScan = useLastScan(uid);

  const data = useMemo(() => {
    const all = jobs ?? [];
    const by = (col: string) => all.filter((j) => columnOf(j.status) === col);
    const setupDone = [
      (profile?.cv?.length ?? 0) >= 200,
      !!profile?.targetRoles,
      (profile?.titleFilter?.positive?.length ?? 0) > 0,
      (stories?.length ?? 0) > 0,
    ].filter(Boolean).length;
    const applied = all.filter((j) => !["Evaluated", "Discarded", "Skip"].includes(j.status));
    const responded = all.filter((j) => ["Responded", "Assessment", "Interview", "Offer", "Hired"].includes(j.status));
    const overdue = all
      .map((j) => ({ j, due: followUpDue(j.status, j.statusChangedAt?.toDate() ?? null, j.followups ?? 0) }))
      .filter((x) => x.due !== null && x.due <= 0) as { j: Job; due: number }[];
    const ready = by("decide").filter((j) => j.global_score >= 4.0 && !j.hard_stop);
    const counts: Record<Stage, number> = {
      setup: setupDone,
      find: inbox?.length ?? 0,
      decide: by("decide").length,
      apply: by("apply").length,
      interview: by("interview").length,
      track: all.length,
      learn: all.length >= 5 ? 3 : 0,
    };
    return { all, setupDone, applied, responded, overdue, ready, counts, interviews: all.filter((j) => j.status === "Interview"), offers: all.filter((j) => j.status === "Offer") };
  }, [jobs, inbox, stories, profile]);

  const actions = useMemo(() => {
    const a: Action[] = [];
    if (!profile?.cv) a.push({ key: "cv", text: t("home.actions.addCv"), href: "/setup", priority: 0 });
    else if (!profile.titleFilter?.positive?.length) a.push({ key: "titles", text: t("home.actions.setTitles"), href: "/setup#titles", priority: 1 });
    for (const o of data.offers) a.push({ key: `offer-${o.id}`, text: t("home.actions.negotiate", { company: o.company }), href: `/jobs/${o.id}?tab=interview`, priority: 2 });
    for (const i of data.interviews) a.push({ key: `int-${i.id}`, text: t("home.actions.prepInterview", { company: i.company }), href: `/jobs/${i.id}?tab=interview`, priority: 3 });
    for (const { j } of data.overdue) a.push({ key: `fu-${j.id}`, text: t("home.actions.followUp", { company: j.company, role: j.role }), href: `/jobs/${j.id}?tab=track`, priority: 4 });
    if (data.ready.length) a.push({ key: "ready", text: t("home.actions.readyToApply", { n: data.ready.length }), href: "/pipeline?stage=decide", priority: 5 });
    if (inbox?.length) a.push({ key: "inbox", text: t("home.actions.reviewInbox", { n: inbox.length }), href: "/find", priority: 6 });
    else if (profile?.cv && !lastScan) a.push({ key: "scan", text: t("home.actions.firstScan", { n: companies?.length || 126 }), href: "/find", priority: 6 });
    if (profile?.cv && stories && stories.length === 0) a.push({ key: "stories", text: t("home.actions.stories"), href: "/stories", priority: 7 });
    if (data.all.length >= 5) a.push({ key: "learn", text: t("home.actions.learn", { n: data.all.length }), href: "/learn", priority: 8 });
    return a.sort((x, y) => x.priority - y.priority).slice(0, 6);
  }, [data, profile, inbox, lastScan, companies, stories, t]);

  // The first incomplete stage is "next"; earlier ones are done.
  const nextStage: Stage = !profile?.cv || data.setupDone < 2 ? "setup" : inbox?.length ? "find" : data.counts.decide ? "decide" : data.counts.apply ? "apply" : "find";
  const responseRate = data.applied.length ? Math.round((data.responded.length / data.applied.length) * 100) : 0;

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold tracking-tight">
        {profile?.name ? t("home.hello", { name: profile.name.split(" ")[0] }) : t("home.helloAnon")}
      </h1>

      <section aria-label={t("home.journey")}>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">{t("home.journey")}</h2>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {STAGES.map((s, i) => (
            <li key={s}>
              <Link
                href={STAGE_HREF[s]}
                className={`flex h-full flex-col rounded-xl border p-3 transition hover:shadow-md ${s === nextStage ? "border-stone-900 bg-white ring-2 ring-stone-900/10" : "border-stone-200 bg-white"}`}
              >
                <span className="text-xs text-stone-400">{i + 1}</span>
                <b className="text-sm">{t(`stages.${s}.title` as MessageKey)}</b>
                <span className="mt-1 text-xs text-stone-500">{t(`stages.${s}.job` as MessageKey)}</span>
                <span className="mt-auto pt-2 text-xs font-medium text-stone-900">{t(`home.stageCount.${s}` as MessageKey, { n: data.counts[s] })}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section className="card">
          <h2 className="mb-3 font-semibold">{t("home.doNext")}</h2>
          {jobs === null ? (
            <p className="text-sm text-stone-500">{t("app.loading")}</p>
          ) : actions.length === 0 ? (
            <p className="text-sm text-stone-600">{t("home.allCaughtUp")}</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {actions.map((a) => (
                <li key={a.key}>
                  <Link href={a.href} className="flex items-center justify-between gap-3 py-3 text-sm hover:text-stone-600">
                    <span>{a.text}</span>
                    <span aria-hidden>→</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <dl className="grid grid-cols-2 gap-4">
            {[
              ["checked", data.all.length],
              ["applied", data.applied.length],
              ["interviews", data.all.filter((j) => ["Interview", "Assessment"].includes(j.status)).length],
              ["offers", data.offers.length],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-stone-500">{t(`home.stats.${k}` as MessageKey)}</dt>
                <dd className="text-2xl font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
            <div className="col-span-2">
              <dt className="text-xs text-stone-500">{t("home.stats.responseRate")}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{responseRate}%</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <RequireAuth>
      <Home />
    </RequireAuth>
  );
}
