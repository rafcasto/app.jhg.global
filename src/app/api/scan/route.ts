import { FieldValue } from "firebase-admin/firestore";
import { errorResponse, HttpError, requireUser } from "@/lib/server/auth";
import { adminDb } from "@/lib/server/firebase-admin";
import { ensureCompanies, scanForUser } from "@/lib/server/scan";

export const maxDuration = 300;

/** POST {action:"seed"} adds career-ops' starter companies; {action:"scan"} scans all enabled boards (no AI cost). */
export async function POST(req: Request) {
  try {
    const { uid } = await requireUser(req);
    const { action } = (await req.json().catch(() => ({}))) as { action?: string };
    const db = adminDb();
    if (action === "seed") {
      await ensureCompanies(db, uid);
      return Response.json({ ok: true });
    }
    if (action !== "scan") throw new HttpError(400, "Unknown action");
    // One manual scan per 10 minutes per user: be a polite client to public job boards.
    const last = (await db.collection("users").doc(uid).collection("meta").doc("lastScan").get()).get("at")?.toDate() as Date | undefined;
    if (last && Date.now() - last.getTime() < 10 * 60_000) throw new HttpError(429, "You scanned a few minutes ago. Try again in a bit.");
    const summary = await scanForUser(db, uid);
    await db.collection("events").add({ uid, type: "scan_completed", props: summary, at: FieldValue.serverTimestamp() });
    return Response.json({ ok: true, summary });
  } catch (err) {
    return errorResponse(err);
  }
}
