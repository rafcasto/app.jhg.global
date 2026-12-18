"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Markdown } from "@/components/markdown";
import { ScoreBadge } from "@/components/score-badge";
import { CopyButton, ErrorNote } from "@/components/ui";
import { useT } from "@/i18n";
import { api } from "@/lib/client/api";
import { runAiTask, useInsight, useJobs } from "@/lib/client/data";
import { track } from "@/lib/client/track";

function CheckJob() {
  const { t, m } = useT();
  const router = useRouter();
  const [mode, setMode] = useState<"url" | "text">("url");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setStep((s) => Math.min(s + 1, m.decide.steps.length - 1)), 12_000);
    return () => clearInterval(id);
  }, [busy, m.decide.steps.length]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    setStep(0);
    track("evaluation_requested", { mode });
    try {
      const { id } = await api<{ id: string }>("/api/evaluate", mode === "url" ? { url } : { text });
      router.push(`/jobs/${id}`);
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      track("evaluation_failed", { mode, reason: msg.slice(0, 80) });
      if (mode === "url" && /paste/i.test(msg)) setMode("text");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <div className="inline-flex rounded-lg bg-stone-200/70 p-1 text-sm">
        {(["url", "text"] as const).map((md) => (
          <button key={md} type="button" onClick={() => setMode(md)} disabled={busy}
            className={`rounded-md px-3 py-1.5 ${mode === md ? "bg-white font-semibold shadow-sm" : "text-stone-600"}`}>
            {md === "url" ? t("decide.link") : t("decide.text")}
          </button>
        ))}
      </div>
      {mode === "url" ? (
        <input type="url" required className="field" placeholder={t("decide.linkPh")} value={url} onChange={(e) => setUrl(e.target.value)} disabled={busy} />
      ) : (
        <textarea required minLength={200} rows={12} className="field" placeholder={t("decide.textPh")} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} />
      )}
      <ErrorNote>{error}</ErrorNote>
      <button className="btn-primary w-full py-3" disabled={busy}>{busy ? m.decide.steps[step] : t("decide.submit")}</button>
      {busy && <p className="text-center text-xs text-stone-500">{t("decide.keepOpen")}</p>}
    </form>
  );
}

function Compare() {
  const { user } = useAuth();
  const { t } = useT();
  const jobs = useJobs(user?.uid);
  const result = useInsight(user?.uid, "compare");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const candidates = (jobs ?? []).filter((j) => j.kind !== "gambit" && !["Rejected", "Discarded", "Skip", "Hired"].includes(j.status)).slice(0, 30);

  if (candidates.length < 2) return null;
  return (
    <section className="card space-y-4">
      <div>
        <h2 className="font-semibold">{t("decide.compareTitle")}</h2>
        <p className="text-sm text-stone-600">{t("decide.compareHelp")}</p>
      </div>
      <ul className="max-h-72 space-y-1 overflow-y-auto">
        {candidates.map((j) => (
          <li key={j.id}>
            <label className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-stone-50">
              <input type="checkbox" checked={picked.includes(j.id)} disabled={!picked.includes(j.id) && picked.length >= 5}
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, j.id] : p.filter((x) => x !== j.id)))} />
              <ScoreBadge score={j.global_score} band={j.band} />
              <span>{j.role} · <span className="text-stone-500">{j.company}</span></span>
            </label>
          </li>
        ))}
      </ul>
      <ErrorNote>{error}</ErrorNote>
      <button className="btn-primary" disabled={busy || picked.length < 2}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await runAiTask("compare", { input: { ids: picked } });
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}>
        {busy ? t("app.working") : t("decide.compare", { n: picked.length })}
      </button>
      {result && (
        <div className="border-t border-stone-100 pt-4">
          <div className="mb-2 flex justify-end"><CopyButton text={result.content} /></div>
          <Markdown>{result.content}</Markdown>
        </div>
      )}
    </section>
  );
}

function Decide() {
  const { profile } = useAuth();
  const { t } = useT();
  if (!profile?.cv)
    return (
      <div className="card mx-auto max-w-md text-center">
        <p className="mb-4">{t("decide.needCv")}</p>
        <Link href="/setup" className="btn-primary">{t("decide.addCv")}</Link>
      </div>
    );
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("decide.title")}</h1>
        <p className="mt-1 text-stone-600">{t("decide.subtitle")}</p>
      </div>
      <CheckJob />
      <Compare />
    </div>
  );
}

export default function DecidePage() {
  return (
    <RequireAuth>
      <Decide />
    </RequireAuth>
  );
}
