"use client";
import { useState } from "react";
import { useAuth } from "./auth-provider";
import { Markdown } from "./markdown";
import { CopyButton, ErrorNote } from "./ui";
import { useRelativeTime, useT } from "@/i18n";
import { runAiTask, useArtifact, type Artifact } from "@/lib/client/data";

export type Field =
  | { name: string; label: string; type: "text" | "textarea"; required?: boolean; placeholder?: string; rows?: number }
  | { name: string; label: string; type: "select"; options: { value: string; label: string }[] };

/**
 * One career-ops mode as a card: inputs → Generate → saved result (live from Firestore).
 * Results persist per job, so users can come back to them.
 */
export function AiTool({
  task, jobId, title, desc, fields = [], web, render, cta, readOnly,
}: {
  task: string;
  jobId: string;
  title: string;
  desc: string;
  fields?: Field[];
  web?: boolean;
  cta?: string;
  /** Show the saved result only (e.g. a pitch created elsewhere). */
  readOnly?: boolean;
  render?: (a: Artifact) => React.ReactNode;
}) {
  const { t } = useT();
  const rel = useRelativeTime();
  const { user } = useAuth();
  const artifact = useArtifact(user?.uid, jobId, task);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.type === "select" ? f.options[0].value : ""])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const hasResult = !!artifact;
  const showForm = !readOnly && (!hasResult || open);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const input = Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim() !== ""));
      await runAiTask(task, { jobId, input });
      setOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="text-sm text-stone-600">{desc}</p>
        </div>
        {hasResult && !open && !readOnly && (
          <button className="btn-ghost px-3 py-1 text-xs" onClick={() => setOpen(true)}>
            {t("app.regenerate")}
          </button>
        )}
      </header>

      {showForm && (
        <form onSubmit={go} className="space-y-3">
          {fields.map((f) => (
            <div key={f.name}>
              <label className="label" htmlFor={`${task}-${f.name}`}>{f.label}</label>
              {f.type === "select" ? (
                <select id={`${task}-${f.name}`} className="field" value={values[f.name]} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}>
                  {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : f.type === "textarea" ? (
                <textarea id={`${task}-${f.name}`} className="field" rows={f.rows ?? 5} required={f.required} placeholder={f.placeholder}
                  value={values[f.name]} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} />
              ) : (
                <input id={`${task}-${f.name}`} className="field" required={f.required} placeholder={f.placeholder}
                  value={values[f.name]} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} />
              )}
            </div>
          ))}
          <ErrorNote>{error}</ErrorNote>
          <div className="flex items-center gap-3">
            <button className="btn-primary" disabled={busy}>
              {busy ? (web ? t("app.researching") : t("app.working")) : (cta ?? (hasResult ? t("app.regenerate") : t("app.generate")))}
            </button>
            {hasResult && <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{t("app.cancel")}</button>}
            <span className="text-xs text-stone-500">{t("app.aiCost")}</span>
          </div>
        </form>
      )}

      {artifact && (
        <div className="border-t border-stone-100 pt-4">
          {render ? (
            render(artifact)
          ) : artifact.kind === "markdown" ? (
            <>
              <div className="mb-2 flex items-center justify-between text-xs text-stone-500">
                <span>{t("learn.lastRun", { when: rel(artifact.createdAt?.toDate()) })}</span>
                <CopyButton text={artifact.content} />
              </div>
              <Markdown>{artifact.content}</Markdown>
            </>
          ) : null}
        </div>
      )}
    </section>
  );
}
