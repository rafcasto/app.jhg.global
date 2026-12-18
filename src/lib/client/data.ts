"use client";
import {
  addDoc, collection, deleteDoc, doc, increment, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where,
  type DocumentData, type Query, type Timestamp,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import type { TailoredCv } from "@/lib/cv";
import type { Band, Evaluation } from "@/lib/evaluation";
import type { Status } from "@/lib/journey";
import { api } from "./api";
import { auth, db } from "./firebase";
import { track } from "./track";

export type Job = Evaluation & {
  id: string;
  band: Band;
  status: Status;
  kind?: "gambit";
  notes?: string;
  jobUrl: string | null;
  jobText: string;
  followups?: number;
  live?: boolean | null;
  createdAt?: Timestamp;
  statusChangedAt?: Timestamp;
};

export type InboxItem = {
  id: string; company: string; title: string; url: string; location: string; comp: string | null;
  publishedAt: string | null; flags: string[]; status: "new" | "dismissed" | "evaluated" | "closed";
  triage?: { score: number; reason: string }; evaluationId?: string; foundAt?: Timestamp;
};

export type Company = {
  id: string; name: string; ats: string; board: string; region?: string; enabled: boolean; source: "career-ops" | "custom";
  lastCount?: number; lastError?: string | null; lastScannedAt?: Timestamp;
};

export type Story = {
  id: string; title: string; theme: string; situation: string; task: string; action: string; result: string; reflection: string;
  skills?: string[]; draft?: boolean;
};

export type Artifact =
  | { kind: "markdown"; content: string; createdAt?: Timestamp; coverage?: { covered: string[]; missing: string[] } }
  | { kind: "cv"; cv: TailoredCv; check: { unverifiedNumbers: string[]; bannedPhrases: string[] }; createdAt?: Timestamp };

export type Insight = { content: string; createdAt?: Timestamp; n?: number };

const uid = () => auth.currentUser?.uid ?? "_";
const userCol = (name: string) => collection(db, "users", uid(), name);

function useLiveQuery<T>(make: () => Query<DocumentData> | null, deps: unknown[]): T[] | null {
  const [rows, setRows] = useState<T[] | null>(null);
  useEffect(() => {
    const q = make();
    if (!q) return;
    return onSnapshot(q, (snap) => setRows(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return rows;
}

function useLiveDoc<T>(path: string[] | null): T | null | undefined {
  const [value, setValue] = useState<T | null | undefined>(undefined);
  const key = path?.join("/") ?? "";
  useEffect(() => {
    if (!path) return;
    return onSnapshot(doc(db, path.join("/")), (s) => setValue(s.exists() ? ({ id: s.id, ...s.data() } as T) : null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return value;
}

export const useJobs = (u: string | undefined) =>
  useLiveQuery<Job>(() => (u ? query(collection(db, "users", u, "evaluations"), orderBy("createdAt", "desc"), limit(300)) : null), [u]);

export const useInbox = (u: string | undefined) =>
  useLiveQuery<InboxItem>(() => (u ? query(collection(db, "users", u, "inbox"), where("status", "==", "new"), limit(500)) : null), [u]);

export const useCompanies = (u: string | undefined) =>
  useLiveQuery<Company>(() => (u ? query(collection(db, "users", u, "companies"), limit(1000)) : null), [u]);

export const useStories = (u: string | undefined) =>
  useLiveQuery<Story>(() => (u ? query(collection(db, "users", u, "stories"), orderBy("createdAt", "desc"), limit(100)) : null), [u]);

export const useJob = (u: string | undefined, id: string) => useLiveDoc<Job>(u ? ["users", u, "evaluations", id] : null);
export const useArtifact = (u: string | undefined, jobId: string, task: string) =>
  useLiveDoc<Artifact>(u ? ["users", u, "evaluations", jobId, "artifacts", task] : null);
export const useInsight = (u: string | undefined, task: string) => useLiveDoc<Insight>(u ? ["users", u, "insights", task] : null);
export const useLastScan = (u: string | undefined) =>
  useLiveDoc<{ companies: number; listings: number; matched: number; added: number; deadBoards: string[]; at?: Timestamp }>(u ? ["users", u, "meta", "lastScan"] : null);

// ---- actions ----

export async function runAiTask<T = unknown>(task: string, opts: { jobId?: string; input?: unknown } = {}): Promise<T> {
  track("ai_task_requested", { task });
  const res = await api<{ result: T }>("/api/ai", { task, ...opts });
  return res.result;
}

export async function setStatus(job: Job, status: Status) {
  await updateDoc(doc(db, "users", uid(), "evaluations", job.id), { status, followups: 0, statusChangedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  track("status_changed", { from: job.status, to: status, band: job.band, score: job.global_score });
}

export async function markFollowupSent(job: Job) {
  await updateDoc(doc(db, "users", uid(), "evaluations", job.id), { followups: increment(1), updatedAt: serverTimestamp() });
  track("followup_sent", { status: job.status });
}

export const saveNotes = (jobId: string, notes: string) =>
  updateDoc(doc(db, "users", uid(), "evaluations", jobId), { notes, updatedAt: serverTimestamp() });

export const deleteJob = (jobId: string) => deleteDoc(doc(db, "users", uid(), "evaluations", jobId));

export async function dismissInbox(id: string) {
  await updateDoc(doc(db, "users", uid(), "inbox", id), { status: "dismissed" });
  track("inbox_dismissed");
}

export async function addCompany(c: { name: string; ats: string; board: string; region?: string }) {
  const id = `${c.ats}__${c.board.toLowerCase()}`.replace(/[^a-z0-9_.-]/gi, "_");
  await setDoc(doc(userCol("companies"), id), { name: c.name, ats: c.ats, board: c.board, region: c.region ?? "", enabled: true, source: "custom", addedAt: serverTimestamp() });
  track("company_added", { ats: c.ats });
}
export const toggleCompany = (c: Company) => updateDoc(doc(userCol("companies"), c.id), { enabled: !c.enabled });
export const removeCompany = (c: Company) => deleteDoc(doc(userCol("companies"), c.id));

export const addStory = (s: Omit<Story, "id">) => addDoc(userCol("stories"), { ...s, createdAt: serverTimestamp() });
export const updateStory = (id: string, s: Partial<Story>) => updateDoc(doc(userCol("stories"), id), { ...s, draft: false });
export const deleteStory = (id: string) => deleteDoc(doc(userCol("stories"), id));
