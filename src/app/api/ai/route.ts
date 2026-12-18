import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { consumeQuota } from "@/lib/server/ai";
import { errorResponse, HttpError, requireUser } from "@/lib/server/auth";
import { adminDb } from "@/lib/server/firebase-admin";
import { runTask } from "@/lib/server/tasks";

// Web-research tasks (interview prep, deep research, gambit) can take a couple of minutes.
export const maxDuration = 300;

const Body = z.object({ task: z.string().max(40), jobId: z.string().max(100).optional(), input: z.unknown().optional() });

export async function POST(req: Request) {
  try {
    const { uid } = await requireUser(req);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "Invalid request");
    const { task, jobId, input } = parsed.data;
    const db = adminDb();
    const prepared = await runTask(db, uid, task, input, jobId);
    if (prepared.cost > 0) await consumeQuota(db, uid, prepared.cost);
    const started = Date.now();
    const result = await prepared.run();
    await db.collection("events").add({ uid, type: "ai_task_completed", props: { task, ms: Date.now() - started }, at: FieldValue.serverTimestamp() });
    return Response.json({ ok: true, result });
  } catch (err) {
    return errorResponse(err);
  }
}
