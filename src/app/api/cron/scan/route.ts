import { adminDb } from "@/lib/server/firebase-admin";
import { scanForUser } from "@/lib/server/scan";

export const maxDuration = 300;

/** Daily scan for users who turned on "Scan every morning". Called by Vercel Cron (see vercel.json). */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const db = adminDb();
  const users = await db.collection("users").where("profile.autoScan", "==", true).limit(200).get();
  const started = Date.now();
  let scanned = 0;
  for (const u of users.docs) {
    if (Date.now() - started > 270_000) break; // stay inside the function budget
    try {
      await scanForUser(db, u.id);
      scanned++;
    } catch (e) {
      console.error("cron scan failed", u.id, e);
    }
  }
  return Response.json({ scanned, eligible: users.size });
}
