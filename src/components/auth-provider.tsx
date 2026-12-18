"use client";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { createContext, useContext, useEffect, useState } from "react";
import type { Profile } from "@/lib/evaluation";
import { auth, db } from "@/lib/client/firebase";
import { track } from "@/lib/client/track";

type Ctx = {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubProfile: (() => void) | undefined;
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      unsubProfile?.();
      if (!u) {
        setProfile(null);
        setLoading(false);
        return;
      }
      unsubProfile = onSnapshot(doc(db, "users", u.uid), (snap) => {
        setProfile((snap.data()?.profile as Profile | undefined) ?? null);
        setLoading(false);
      });
      track("session_start");
    });
    return () => {
      unsub();
      unsubProfile?.();
    };
  }, []);

  const value: Ctx = {
    user,
    profile,
    loading,
    signIn: async () => {
      await signInWithPopup(auth, new GoogleAuthProvider());
    },
    signOutUser: () => signOut(auth),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
