"use client";
import { useState } from "react";
import { RequireAuth } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Badge, ErrorNote } from "@/components/ui";
import { useT } from "@/i18n";
import { addStory, deleteStory, runAiTask, updateStory, useStories, type Story } from "@/lib/client/data";

const FIELDS = ["situation", "task", "action", "result", "reflection"] as const;

function StoryCard({ s }: { s: Story }) {
  const { t } = useT();
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState<Story>(s);
  const needsWork = FIELDS.some((f) => /\[ADD/i.test(s[f] ?? ""));
  return (
    <li className="card space-y-3">
      {edit ? (
        <>
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <input className="field" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} aria-label={t("stories.fields.title")} />
            <input className="field" value={draft.theme} onChange={(e) => setDraft({ ...draft, theme: e.target.value })} aria-label={t("stories.fields.theme")} />
          </div>
          {FIELDS.map((f) => (
            <div key={f}>
              <label className="label">{t(`stories.fields.${f}`)}</label>
              <textarea className="field" rows={2} value={draft[f]} onChange={(e) => setDraft({ ...draft, [f]: e.target.value })} />
            </div>
          ))}
          <div className="flex gap-2">
            <button className="btn-primary" onClick={async () => { const { id, ...rest } = draft; await updateStory(id, rest); setEdit(false); }}>{t("stories.done")}</button>
            <button className="btn-ghost" onClick={() => { setDraft(s); setEdit(false); }}>{t("app.cancel")}</button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{s.title}</h3>
            <Badge>{s.theme}</Badge>
            {(s.draft || needsWork) && <Badge tone="amber">{t("stories.draft")}</Badge>}
            <span className="ml-auto flex gap-1">
              <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setEdit(true)}>{t("stories.edit")}</button>
              <button className="btn-ghost px-2 py-1 text-xs text-rose-700" onClick={() => confirm(t("stories.deleteConfirm")) && deleteStory(s.id)}>{t("app.delete")}</button>
            </span>
          </div>
          <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[6rem_1fr]">
            {FIELDS.map((f) => (
              <div key={f} className="contents">
                <dt className="font-medium text-stone-500">{t(`stories.fields.${f}`)}</dt>
                <dd className="text-stone-800">{s[f]}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </li>
  );
}

function Stories() {
  const { user } = useAuth();
  const { t } = useT();
  const stories = useStories(user?.uid);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("stories.title")}</h1>
          <p className="mt-1 text-stone-600">{t("stories.subtitle")}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost border border-stone-300" onClick={() => addStory({ title: "New story", theme: "impact", situation: "", task: "", action: "", result: "", reflection: "", draft: true })}>{t("stories.add")}</button>
          <button className="btn-primary" disabled={busy} onClick={async () => {
            setBusy(true); setError(null);
            try { await runAiTask("stories_from_cv"); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
          }}>{busy ? t("app.working") : t("stories.draftFromCv")}</button>
        </div>
      </div>
      <ErrorNote>{error}</ErrorNote>
      {stories === null ? <p className="text-sm text-stone-500">{t("app.loading")}</p>
        : stories.length === 0 ? <p className="card text-sm text-stone-600">{t("stories.empty")}</p>
        : <ul className="space-y-4">{stories.map((s) => <StoryCard key={s.id} s={s} />)}</ul>}
    </div>
  );
}

export default function StoriesPage() {
  return (
    <RequireAuth>
      <Stories />
    </RequireAuth>
  );
}
