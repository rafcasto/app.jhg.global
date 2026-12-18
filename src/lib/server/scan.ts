import "server-only";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import defaultTitleFilter from "@/data/default-title-filter.json";
import starter from "@/data/starter-companies.json";
import type { Profile, TitleFilter } from "@/lib/evaluation";
import { BoardError, listJobs, type Ats, type Listing } from "./ats";

const CONCURRENCY = 8;
const MAX_COMPANIES = 300;
const MAX_NEW_PER_SCAN = 200;
const STALE_DAYS = 45;
const EVERGREEN_RE = /\b(general application|talent (pool|community|network)|future opportunit|open application|spontaneous|expression of interest|join our (team|talent))\b/i;

export type Company = { id: string; name: string; ats: Ats; board: string; region?: string; enabled: boolean };

/** career-ops title_filter semantics: substring match, `word:X` = whole word. */
export function matchesTitle(title: string, filter: TitleFilter): boolean {
  const t = title.toLowerCase();
  const hit = (kw: string) => {
    if (kw.startsWith("word:")) {
      const w = kw.slice(5).trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(^|[^\\p{L}\\p{N}])${w}([^\\p{L}\\p{N}]|$)`, "u").test(t);
    }
    return t.includes(kw.toLowerCase());
  };
  if (filter.negative.some(hit)) return false;
  return filter.positive.length === 0 || filter.positive.some(hit);
}

export const urlKey = (u: string) => {
  try {
    const x = new URL(u);
    return `${x.hostname}${x.pathname}`.replace(/\/+$/, "").toLowerCase();
  } catch {
    return u.toLowerCase();
  }
};
export const ctKey = (company: string, title: string) => `${company}|${title}`.toLowerCase().replace(/\s+/g, " ").trim();

/** Seeds career-ops' curated starter list the first time a user opens Find. */
export async function ensureCompanies(db: Firestore, uid: string): Promise<void> {
  const userRef = db.collection("users").doc(uid);
  const snap = await userRef.get();
  if (snap.data()?.companiesSeeded) return;
  const batch = db.batch();
  for (const c of starter) {
    const id = `${c.ats}__${c.board.toLowerCase()}`.replace(/[^a-z0-9_.-]/gi, "_");
    batch.set(userRef.collection("companies").doc(id), { name: c.name, ats: c.ats, board: c.board, region: c.region, enabled: true, source: "career-ops", addedAt: FieldValue.serverTimestamp() });
  }
  batch.set(userRef, { companiesSeeded: true }, { merge: true });
  await batch.commit();
}

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

export type ScanSummary = { companies: number; listings: number; matched: number; added: number; failed: number; deadBoards: string[] };

export async function scanForUser(db: Firestore, uid: string): Promise<ScanSummary> {
  await ensureCompanies(db, uid);
  const userRef = db.collection("users").doc(uid);
  const profile = (await userRef.get()).data()?.profile as Profile | undefined;
  const filter = profile?.titleFilter?.positive?.length ? profile.titleFilter : (defaultTitleFilter as TitleFilter);

  const companies = (await userRef.collection("companies").where("enabled", "==", true).limit(MAX_COMPANIES).get()).docs.map(
    (d) => ({ id: d.id, ...d.data() }) as Company,
  );

  // Everything the user has already seen: inbox + evaluated jobs.
  const [inboxSnap, evalSnap] = await Promise.all([
    userRef.collection("inbox").select("urlKey", "ctKey").get(),
    userRef.collection("evaluations").select("jobUrl", "company", "role").get(),
  ]);
  const seenUrls = new Set<string>();
  const seenCt = new Map<string, string>();
  for (const d of inboxSnap.docs) {
    seenUrls.add(d.get("urlKey"));
    seenCt.set(d.get("ctKey"), d.get("urlKey"));
  }
  for (const d of evalSnap.docs) {
    if (d.get("jobUrl")) seenUrls.add(urlKey(d.get("jobUrl")));
    seenCt.set(ctKey(d.get("company") ?? "", d.get("role") ?? ""), d.get("jobUrl") ? urlKey(d.get("jobUrl")) : "");
  }

  const results = await pool(companies, CONCURRENCY, async (c) => {
    try {
      return { c, jobs: await listJobs({ ats: c.ats, board: c.board, region: c.region }), error: null as string | null };
    } catch (e) {
      return { c, jobs: [] as Listing[], error: e instanceof BoardError ? e.kind : "network" };
    }
  });

  const summary: ScanSummary = { companies: companies.length, listings: 0, matched: 0, added: 0, failed: 0, deadBoards: [] };
  let batch = db.batch();
  let ops = 0;
  const flush = async () => {
    if (ops) await batch.commit();
    batch = db.batch();
    ops = 0;
  };

  for (const { c, jobs, error } of results) {
    summary.listings += jobs.length;
    if (error) summary.failed++;
    if (error === "gone") summary.deadBoards.push(c.name);
    batch.update(userRef.collection("companies").doc(c.id), {
      lastScannedAt: FieldValue.serverTimestamp(),
      lastCount: jobs.length,
      lastError: error,
    });
    ops++;

    // Dedupe within a company by title (career-ops default: one role per company+title).
    const byTitle = new Map<string, Listing>();
    for (const j of jobs) if (matchesTitle(j.title, filter) && !byTitle.has(j.title.toLowerCase())) byTitle.set(j.title.toLowerCase(), j);
    summary.matched += byTitle.size;

    for (const j of byTitle.values()) {
      if (summary.added >= MAX_NEW_PER_SCAN) break;
      const uk = urlKey(j.url);
      const ck = ctKey(c.name, j.title);
      if (seenUrls.has(uk)) continue;
      const flags: string[] = [];
      const prevUrl = seenCt.get(ck);
      if (prevUrl !== undefined) flags.push("repost");
      if (j.publishedAt && Date.now() - Date.parse(j.publishedAt) > STALE_DAYS * 86_400_000) flags.push("stale");
      if (EVERGREEN_RE.test(j.title)) flags.push("evergreen");
      seenUrls.add(uk);
      seenCt.set(ck, uk);
      batch.set(userRef.collection("inbox").doc(), {
        company: c.name,
        companyId: c.id,
        ats: c.ats,
        board: c.board,
        region: c.region ?? "",
        jobId: j.jobId,
        title: j.title,
        url: j.url,
        urlKey: uk,
        ctKey: ck,
        location: j.location,
        comp: j.comp ?? null,
        publishedAt: j.publishedAt,
        flags,
        status: "new",
        foundAt: FieldValue.serverTimestamp(),
      });
      ops++;
      summary.added++;
      if (ops >= 450) await flush();
    }
    if (ops >= 450) await flush();
  }
  batch.set(userRef.collection("meta").doc("lastScan"), { ...summary, at: FieldValue.serverTimestamp() });
  ops++;
  await flush();
  return summary;
}
