"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { RequireAuth } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Badge, ErrorNote, Tabs } from "@/components/ui";
import { useRelativeTime, useT, type MessageKey } from "@/i18n";
import { parseBoardUrl } from "@/lib/board-url";
import { api } from "@/lib/client/api";
import {
  addCompany, dismissInbox, removeCompany, runAiTask, toggleCompany, useCompanies, useInbox, useLastScan,
  type Company, type InboxItem,
} from "@/lib/client/data";
import { track } from "@/lib/client/track";

type Tab = "inbox" | "companies" | "pitch";

function Inbox({ companies }: { companies: Company[] | null }) {
  const { user } = useAuth();
  const { t } = useT();
  const rel = useRelativeTime();
  const router = useRouter();
  const inbox = useInbox(user?.uid);
  const lastScan = useLastScan(user?.uid);
  const [filter, setFilter] = useState<"all" | "promising" | "flagged">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [scanning, setScanning] = useState(false);
  const [scoring, setScoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enabled = companies?.filter((c) => c.enabled).length ?? 0;

  const rows = useMemo(() => {
    const r = (inbox ?? []).filter((i) =>
      filter === "promising" ? (i.triage?.score ?? 0) >= 3.5 : filter === "flagged" ? i.flags.length > 0 : true,
    );
    return r.sort((a, b) => (b.triage?.score ?? 0) - (a.triage?.score ?? 0) || (b.foundAt?.toMillis() ?? 0) - (a.foundAt?.toMillis() ?? 0));
  }, [inbox, filter]);

  async function scan() {
    setError(null);
    setScanning(true);
    try {
      await api("/api/scan", { action: "scan" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setScanning(false);
    }
  }

  async function quickScore() {
    setError(null);
    setScoring(true);
    try {
      const ids = (inbox ?? []).filter((i) => !i.triage).slice(0, 40).map((i) => i.id);
      if (ids.length) await runAiTask("triage", { input: { ids } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setScoring(false);
    }
  }

  async function check(ids: string[]) {
    setError(null);
    track("batch_check", { n: ids.length });
    let lastId: string | null = null;
    // career-ops batch mode, gently: two at a time.
    const queue = [...ids];
    await Promise.all(
      [0, 1].map(async () => {
        while (queue.length) {
          const id = queue.shift()!;
          setBusy((b) => ({ ...b, [id]: true }));
          try {
            lastId = (await api<{ id: string }>("/api/evaluate", { inboxId: id })).id;
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy((b) => ({ ...b, [id]: false }));
          }
        }
      }),
    );
    setSelected(new Set());
    if (ids.length === 1 && lastId) router.push(`/jobs/${lastId}`);
  }

  const flagTone = { repost: "amber", stale: "amber", evergreen: "rose" } as const;

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-stone-600">
          {lastScan
            ? t("find.lastScan", { when: rel(lastScan.at?.toDate()), listings: lastScan.listings, matched: lastScan.matched, added: lastScan.added })
            : t("find.neverScanned")}
          {lastScan?.deadBoards?.length ? <span className="ml-2 text-amber-800">{t("find.deadBoards", { n: lastScan.deadBoards.length })}</span> : null}
        </div>
        <button className="btn-primary" onClick={scan} disabled={scanning || enabled === 0}>
          {scanning ? t("find.scanning", { n: enabled }) : t("find.scanNow")}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["all", "promising", "flagged"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-sm ${filter === f ? "bg-stone-900 text-white" : "bg-stone-200/70 text-stone-700"}`}>
            {t(`find.filter${f[0].toUpperCase()}${f.slice(1)}` as MessageKey)}
          </button>
        ))}
        <span className="ml-auto flex gap-2">
          <button className="btn-ghost border border-stone-300" title={t("find.quickScoreHelp")} onClick={quickScore} disabled={scoring || !inbox?.length}>
            {scoring ? t("app.working") : t("find.quickScore")}
          </button>
          {selected.size > 0 && (
            <button className="btn-primary" onClick={() => check([...selected])}>{t("find.checkSelected", { n: selected.size })}</button>
          )}
        </span>
      </div>
      <ErrorNote>{error}</ErrorNote>

      {inbox === null ? (
        <p className="text-sm text-stone-500">{t("app.loading")}</p>
      ) : rows.length === 0 ? (
        <p className="card text-sm text-stone-600">{t("find.empty")}</p>
      ) : (
        <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {rows.map((i: InboxItem) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <input type="checkbox" aria-label={i.title} checked={selected.has(i.id)}
                onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(i.id); else n.delete(i.id); return n; })} />
              <div className="min-w-0 flex-1">
                <a href={i.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">{i.title}</a>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
                  <span>{i.company}</span>
                  {i.location && <span>· {i.location}</span>}
                  {i.comp && <span>· {i.comp}</span>}
                  {i.publishedAt && <span>· {t("find.posted", { when: rel(new Date(i.publishedAt)) })}</span>}
                  {i.flags.map((f) => (
                    <Badge key={f} tone={flagTone[f as keyof typeof flagTone] ?? "stone"} title={t(`find.flags.${f}Help` as MessageKey)}>
                      {t(`find.flags.${f}` as MessageKey)}
                    </Badge>
                  ))}
                </div>
                {i.triage && (
                  <p className="mt-1 text-xs text-stone-600">
                    <b className="tabular-nums">{i.triage.score.toFixed(1)}</b> · {i.triage.reason}
                  </p>
                )}
              </div>
              <div className="flex gap-1">
                <button className="btn-primary px-3 py-1.5 text-xs" disabled={busy[i.id]} onClick={() => check([i.id])}>
                  {busy[i.id] ? t("find.checking") : t("find.checkFit")}
                </button>
                <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => dismissInbox(i.id)}>{t("find.dismiss")}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type RegistryRow = [string, string, string, string];

function Companies({ companies }: { companies: Company[] | null }) {
  const { t } = useT();
  const [registry, setRegistry] = useState<RegistryRow[] | null>(null);
  const [q, setQ] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const have = useMemo(() => new Set((companies ?? []).map((c) => `${c.ats}:${c.board.toLowerCase()}`)), [companies]);

  useEffect(() => {
    fetch("/registry.json").then((r) => r.json()).then(setRegistry).catch(() => setRegistry([]));
  }, []);

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2 || !registry) return [];
    return registry.filter((r) => r[0].toLowerCase().includes(s)).slice(0, 20);
  }, [q, registry]);

  const sorted = useMemo(() => [...(companies ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [companies]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-stone-600">{t("find.companies.help")}</p>
      <div className="card space-y-3">
        <input className="field" placeholder={registry ? t("find.companies.search") : t("find.companies.loadingRegistry")} value={q} onChange={(e) => setQ(e.target.value)} />
        {matches.length > 0 && (
          <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto rounded-lg border border-stone-200">
            {matches.map(([name, ats, board, region]) => {
              const added = have.has(`${ats}:${board.toLowerCase()}`);
              return (
                <li key={`${ats}:${board}`} className="flex items-center justify-between px-3 py-2 text-sm">
                  <span>{name} <span className="text-xs text-stone-500">{ats}</span></span>
                  <button className="btn-ghost px-2 py-0.5 text-xs" disabled={added} onClick={() => addCompany({ name, ats, board, region })}>
                    {added ? t("find.companies.added") : t("find.companies.add")}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            const ref = parseBoardUrl(url.trim());
            if (!ref) return setError(t("find.companies.unsupported"));
            await addCompany({ name: ref.board, ...ref });
            setUrl("");
          }}
        >
          <input className="field" placeholder={t("find.companies.orPaste")} value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn-primary">{t("find.companies.add")}</button>
        </form>
        <ErrorNote>{error}</ErrorNote>
      </div>

      <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white">
        {sorted.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
            <label className="flex flex-1 items-center gap-2">
              <input type="checkbox" checked={c.enabled} onChange={() => toggleCompany(c)} aria-label={t("find.companies.enabled")} />
              <span className={c.enabled ? "" : "text-stone-400"}>{c.name}</span>
              <span className="text-xs text-stone-400">{c.ats}</span>
            </label>
            {c.lastError === "gone" ? <Badge tone="rose">{t("find.companies.gone")}</Badge> : c.lastError ? <Badge tone="amber">{t("find.companies.error")}</Badge> : null}
            {typeof c.lastCount === "number" && <span className="text-xs text-stone-500">{t("find.companies.jobs", { n: c.lastCount })}</span>}
            <span className="text-xs text-stone-400">{t(`find.companies.source.${c.source ?? "custom"}` as MessageKey)}</span>
            <button className="text-xs text-stone-400 hover:text-rose-700" onClick={() => removeCompany(c)}>{t("find.companies.remove")}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Pitch() {
  const { t } = useT();
  const router = useRouter();
  const [company, setCompany] = useState("");
  const [url, setUrl] = useState("");
  const [angle, setAngle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="card max-w-2xl space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          const r = await runAiTask<{ id: string }>("gambit", { input: { company, url: url || undefined, angle: angle || undefined } });
          router.push(`/jobs/${r.id}`);
        } catch (err) {
          setError((err as Error).message);
          setBusy(false);
        }
      }}
    >
      <p className="text-sm text-stone-600">{t("find.pitch.help")}</p>
      <div>
        <label className="label" htmlFor="pc">{t("find.pitch.company")}</label>
        <input id="pc" className="field" required value={company} onChange={(e) => setCompany(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="pu">{t("find.pitch.url")}</label>
        <input id="pu" className="field" type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="pa">{t("find.pitch.angle")}</label>
        <textarea id="pa" className="field" rows={3} placeholder={t("find.pitch.anglePh")} value={angle} onChange={(e) => setAngle(e.target.value)} />
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={busy}>{busy ? t("app.researching") : t("find.pitch.go")}</button>
        <span className="text-xs text-stone-500">{t("app.aiCost2")}</span>
      </div>
    </form>
  );
}

function Find() {
  const { user } = useAuth();
  const { t } = useT();
  const companies = useCompanies(user?.uid);
  const [tab, setTab] = useState<Tab>("inbox");

  // First visit: copy career-ops' curated starter list into the user's companies.
  useEffect(() => {
    if (companies && companies.length === 0) api("/api/scan", { action: "seed" }).catch(() => {});
  }, [companies]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("find.title")}</h1>
        <p className="mt-1 text-stone-600">{t("find.subtitle")}</p>
      </div>
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "inbox", label: t("find.tabs.inbox") },
          { id: "companies", label: t("find.tabs.companies", { n: companies?.length ?? 0 }) },
          { id: "pitch", label: t("find.tabs.pitch") },
        ]}
      />
      {tab === "inbox" && <Inbox companies={companies} />}
      {tab === "companies" && <Companies companies={companies} />}
      {tab === "pitch" && <Pitch />}
    </div>
  );
}

export default function FindPage() {
  return (
    <RequireAuth>
      <Find />
    </RequireAuth>
  );
}
