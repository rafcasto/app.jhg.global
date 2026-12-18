import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
}

function adminApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  // The private key is stored base64-encoded so multi-line PEM survives Vercel's env UI.
  const privateKey = Buffer.from(required("FIREBASE_PRIVATE_KEY_BASE64"), "base64").toString("utf8");
  return initializeApp({
    credential: cert({
      projectId: required("FIREBASE_PROJECT_ID"),
      clientEmail: required("FIREBASE_CLIENT_EMAIL"),
      privateKey,
    }),
  });
}

export const adminAuth = () => getAuth(adminApp());
export const adminDb = () => getFirestore(adminApp());
