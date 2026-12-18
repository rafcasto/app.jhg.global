"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/components/auth-provider";
import { useT, type MessageKey } from "@/i18n";
import { STAGES } from "@/lib/journey";
import { track } from "@/lib/client/track";

export default function Landing() {
  const { user, loading, signIn } = useAuth();
  const { t } = useT();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) router.replace("/home");
  }, [loading, user, router]);

  return (
    <section className="mx-auto max-w-3xl py-8 text-center">
      <p className="mb-4 text-sm font-medium uppercase tracking-widest text-stone-500">{t("app.tagline")}</p>
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{t("landing.title")}</h1>
      <p className="mx-auto mt-5 max-w-2xl text-lg text-stone-600">{t("landing.subtitle")}</p>
      <div className="mt-8 flex justify-center">
        <button className="btn-primary px-6 py-3 text-base" disabled={loading} onClick={async () => { await signIn(); track("sign_in"); }}>
          {t("app.signIn")}
        </button>
      </div>

      <ol className="mx-auto mt-12 grid max-w-3xl grid-cols-2 gap-2 text-left sm:grid-cols-4 lg:grid-cols-7">
        {STAGES.map((s, i) => (
          <li key={s} className="rounded-lg border border-stone-200 bg-white p-3">
            <span className="text-xs text-stone-400">{i + 1}</span>
            <b className="block text-sm">{t(`stages.${s}.title` as MessageKey)}</b>
            <span className="text-xs text-stone-500">{t(`stages.${s}.job` as MessageKey)}</span>
          </li>
        ))}
      </ol>

      <ul className="mx-auto mt-8 grid max-w-3xl gap-4 text-left text-sm text-stone-600 sm:grid-cols-3">
        {(["p1", "p2", "p3"] as const).map((k) => (
          <li key={k} className="card">
            <b className="block text-stone-900">{t(`landing.${k}Title`)}</b>
            {t(`landing.${k}`)}
          </li>
        ))}
      </ul>
    </section>
  );
}
