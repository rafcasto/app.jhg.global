"use client";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { auth, db, initAnalytics } from "./firebase";

/**
 * Logs a product event to Firestore (for hypothesis metrics, see LEAN-UX.md)
 * and to Google Analytics when available. Never throws.
 */
export async function track(type: string, props: Record<string, string | number | boolean> = {}) {
  try {
    const uid = auth.currentUser?.uid;
    if (uid) await addDoc(collection(db, "events"), { uid, type, props, at: serverTimestamp() });
    const analytics = await initAnalytics();
    if (analytics) {
      const { logEvent } = await import("firebase/analytics");
      logEvent(analytics, type, props);
    }
  } catch {
    /* analytics must never break the app */
  }
}
