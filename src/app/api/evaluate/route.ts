import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { scoreBand, type Profile } from "@/lib/evaluation";
import { consumeQuota } from "@/lib/server/ai";
import { BoardError, fetchJobDescription, parseJobUrl, type Ats } from "@/lib/server/ats";
import { errorResponse, HttpError, requireUser } from "@/lib/server/auth";
import { evaluateJob, MODEL } from "@/lib/server/claude";
import { fetchJobText } from "@/lib/server/fetch-job";
import { adminDb } from "@/lib/server/firebase-admin";

// An evaluation typically takes 15–90s.
export const maxDuration = 300;

const Body = z
  .object({
    url: z.string().trim().max(2000).optional(),
    text: z.string().trim().max(60_000).optional(),
    inboxId: z.string().max(100).optional(),
  })
  .refine((b) => b.inboxId || (b.url && b.url.length > 0) || (b.text && b.text.length >= 200), {
    message: "Paste a job link, or at least a few paragraphs of the job description.",
  });

type AtsRef = { ats: Ats; board: string; region?: string; atsJobId: string };

export async function POST(req: Request) {
  try {
    const { uid } = await requireUser(req);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request");
    const { text, inboxId } = parsed.data;
    let url = parsed.data.url || null;

    const db = adminDb();
    const userRef = db.collection("users").doc(uid);
    const profile = (await userRef.get()).data()?.profile as Profile | undefined;
    if (!profile?.cv || profile.cv.trim().length < 200) {
      throw new HttpError(409, "Add your CV first so we have something to compare against.");
    }

    // Resolve the job text. ATS API first (also proves the posting is still live), then page fetch.
    let ref: AtsRef | null = null;
    const inboxRef = inboxId ? userRef.collection("inbox").doc(inboxId) : null;
    if (inboxRef) {
      const inbox = await inboxRef.get();
      if (!inbox.exists) throw new HttpError(404, "That job is no longer in your inbox.");
      ref = { ats: inbox.get("ats"), board: inbox.get("board"), region: inbox.get("region"), atsJobId: inbox.get("jobId") };
      url = inbox.get("url");
    } else if (url) {
      const p = parseJobUrl(url);
      if (p) ref = { ats: p.ats, board: p.board, region: p.region, atsJobId: p.jobId };
    }

    await consumeQuota(db, uid, 1);
    const started = Date.now();
    let jobText = text && text.length >= 200 ? text : "";
    if (!jobText && ref) {
      try {
        jobText = await fetchJobDescription(ref, ref.atsJobId);
      } catch (e) {
        if (e instanceof BoardError && e.kind === "gone") {
          if (inboxRef) await inboxRef.update({ status: "closed" });
          throw new HttpError(410, "This posting has closed. Nothing to apply to.");
        }
      }
    }
    if (!jobText && url) jobText = await fetchJobText(url);
    if (!jobText) throw new HttpError(422, "We couldn't read that job. Paste the text instead.");

    const evaluation = await evaluateJob(profile, jobText.slice(0, 60_000), url);
    const band = scoreBand(evaluation.global_score, evaluation.hard_stop);

    const evalRef = userRef.collection("evaluations").doc();
    await evalRef.set({
      ...evaluation,
      band,
      status: "Evaluated",
      jobUrl: url,
      jobText,
      ...(ref ? { ats: ref.ats, board: ref.board, region: ref.region ?? "", atsJobId: ref.atsJobId, live: true } : {}),
      inboxId: inboxId ?? null,
      model: MODEL,
      followups: 0,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      statusChangedAt: FieldValue.serverTimestamp(),
    });
    if (inboxRef) await inboxRef.update({ status: "evaluated", evaluationId: evalRef.id, score: evaluation.global_score, band });
    await db.collection("events").add({
      uid,
      type: "evaluation_completed",
      props: { band, score: evaluation.global_score, source: inboxId ? "inbox" : text ? "text" : "url", ms: Date.now() - started },
      at: FieldValue.serverTimestamp(),
    });

    return Response.json({ id: evalRef.id });
  } catch (err) {
    return errorResponse(err);
  }
}
