"use client";
import { deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { RequireAuth } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { ErrorNote } from "@/components/ui";
import { useT } from "@/i18n";
import type { Profile, TitleFilter } from "@/lib/evaluation";
import { runAiTask } from "@/lib/client/data";
import { db } from "@/lib/client/firebase";
import { track } from "@/lib/client/track";

const EMPTY: Profile = { name: "", cv: "", targetRoles: "", dealbreakers: "", compTarget: "", location: "", language: "en", titleFilter: { positive: [], negative: [] }, autoScan: false };

function Chips({ label, words, onChange, tone }: { label: string; words: string[]; onChange: (w: string[]) => void; tone: "emerald" | "rose" }) {
  const { t } = useT();
  const [draft, setDraft] = useState("");
  const color = tone === "emerald" ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900";
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex min-h-11 flex-wrap gap-1.5 rounded-lg border border-stone-300 bg-white p-2">
        {words.map((w) => (
          <span key={w} className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs ${color}`}>
            {w}
            <button type="button" aria-label={`Remove ${w}`} onClick={() => onChange(words.filter((x) => x !== w))}>×</button>
          </span>
        ))}
        <input
          className="min-w-40 flex-1 text-sm outline-none"
          placeholder={t("setup.addKeyword")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && draft.trim()) {
              e.preventDefault();
              if (!words.includes(draft.trim())) onChange([...words, draft.trim()]);
              setDraft("");
            }
          }}
        />
      </div>
    </div>
  );
}

function SetupForm() {
  const { user, profile } = useAuth();
  const { t } = useT();
  const router = useRouter();
  const [form, setForm] = useState<Profile>({ ...EMPTY, ...profile, name: profile?.name || user?.displayName || "" });
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [adjacent, setAdjacent] = useState<{ title: string; why: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const isFirstTime = !profile?.cv;
  const filter: TitleFilter = form.titleFilter ?? { positive: [], negative: [] };

  const set = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setFilter = (f: TitleFilter) => setForm((p) => ({ ...p, titleFilter: f }));

  async function importPdf(file: File) {
    setError(null);
    setImporting(true);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      const r = await runAiTask<{ cv_markdown: string; name: string; target_roles_guess: string; location_guess: string }>("import_cv", { input: { pdfBase64: btoa(bin) } });
      setForm((f) => ({ ...f, cv: r.cv_markdown, name: f.name || r.name, targetRoles: f.targetRoles || r.target_roles_guess, location: f.location || r.location_guess }));
      setImported(true);
      track("cv_imported", { kind: "pdf" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setImporting(false);
    }
  }

  async function suggest() {
    setError(null);
    setSuggesting(true);
    try {
      await persist(false);
      const r = await runAiTask<{ positive: string[]; negative: string[]; adjacent_titles: { title: string; why: string }[] }>("suggest_titles");
      setFilter({ positive: [...new Set([...filter.positive, ...r.positive])], negative: [...new Set([...filter.negative, ...r.negative])] });
      setAdjacent(r.adjacent_titles);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSuggesting(false);
    }
  }

  async function persist(navigate: boolean) {
    if (!user) return;
    setSaving(true);
    await setDoc(doc(db, "users", user.uid), { profile: form, updatedAt: serverTimestamp() }, { merge: true });
    track(isFirstTime ? "profile_created" : "profile_updated", { cv_chars: form.cv.length, titles: filter.positive.length });
    setSaving(false);
    if (navigate && isFirstTime) router.push("/find");
  }

  async function remove() {
    if (!user || !confirm(t("setup.deleteConfirm"))) return;
    await deleteDoc(doc(db, "users", user.uid));
    setForm(EMPTY);
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); persist(true); }} className="mx-auto max-w-3xl space-y-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("setup.title")}</h1>
        <p className="mt-1 text-stone-600">{t("setup.subtitle")}</p>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("setup.step1")}</h2>
        <p className="text-sm text-stone-600">{t("setup.step1Help")}</p>
        <div className="flex items-center gap-3">
          <input ref={fileRef} type="file" accept="application/pdf" hidden onChange={(e) => e.target.files?.[0] && importPdf(e.target.files[0])} />
          <button type="button" className="btn-ghost border border-stone-300" disabled={importing} onClick={() => fileRef.current?.click()}>
            {importing ? t("setup.importing") : t("setup.uploadPdf")}
          </button>
          {imported && <span className="text-sm text-emerald-800">{t("setup.importReview")}</span>}
        </div>
        <label className="label" htmlFor="cv">{t("setup.cvLabel")}</label>
        <textarea id="cv" required minLength={200} rows={14} className="field font-mono text-xs" value={form.cv} onChange={set("cv")} />
        {form.cv.length > 0 && form.cv.length < 200 && <p className="text-xs text-amber-700">{t("setup.cvTooShort")}</p>}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">{t("setup.step2")}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {(
            [
              ["targetRoles", "setup.targetRoles", "setup.targetRolesPh"],
              ["compTarget", "setup.compTarget", "setup.compTargetPh"],
              ["location", "setup.location", "setup.locationPh"],
              ["dealbreakers", "setup.dealbreakers", "setup.dealbreakersPh"],
            ] as const
          ).map(([k, label, ph]) => (
            <div key={k}>
              <label className="label" htmlFor={k}>{t(label)}</label>
              <input id={k} className="field" value={(form[k] as string) ?? ""} onChange={set(k)} placeholder={t(ph)} />
            </div>
          ))}
        </div>
      </section>

      <section id="titles" className="scroll-mt-20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t("setup.step3")}</h2>
          <button type="button" className="btn-ghost border border-stone-300" disabled={suggesting || form.cv.length < 200} onClick={suggest}>
            {suggesting ? t("app.working") : t("setup.suggestTitles")}
          </button>
        </div>
        <p className="text-sm text-stone-600">{t("setup.step3Help")}</p>
        <Chips label={t("setup.include")} words={filter.positive} onChange={(w) => setFilter({ ...filter, positive: w })} tone="emerald" />
        <Chips label={t("setup.exclude")} words={filter.negative} onChange={(w) => setFilter({ ...filter, negative: w })} tone="rose" />
        {adjacent.length > 0 && (
          <div className="card">
            <h3 className="mb-2 text-sm font-semibold">{t("setup.adjacent")}</h3>
            <ul className="space-y-2 text-sm">
              {adjacent.map((a) => (
                <li key={a.title} className="flex items-start justify-between gap-3">
                  <span><b>{a.title}</b> <span className="text-stone-600">{a.why}</span></span>
                  <button type="button" className="btn-ghost px-2 py-0.5 text-xs" disabled={filter.positive.includes(a.title)}
                    onClick={() => setFilter({ ...filter, positive: [...filter.positive, a.title] })}>
                    {filter.positive.includes(a.title) ? t("app.saved") : t("setup.addToInclude")}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("setup.step4")}</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!form.autoScan} onChange={(e) => setForm((f) => ({ ...f, autoScan: e.target.checked }))} />
          {t("setup.autoScan")}
        </label>
      </section>

      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap items-center gap-3 border-t border-stone-200 pt-6">
        <button className="btn-primary" disabled={saving || form.cv.length < 200}>
          {saving ? t("app.saving") : isFirstTime ? t("setup.saveAndContinue") : t("app.save")}
        </button>
        <Link href="/stories" className="btn-ghost">{t("setup.storiesLink")}</Link>
        {!isFirstTime && (
          <button type="button" onClick={remove} className="btn-ghost ml-auto text-rose-700">{t("setup.deleteAll")}</button>
        )}
      </div>
      <p className="text-xs text-stone-500">{t("setup.privacy")}</p>
    </form>
  );
}

export default function SetupPage() {
  return (
    <RequireAuth>
      <SetupForm />
    </RequireAuth>
  );
}
