"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { LocaleProvider, useT, type MessageKey } from "@/i18n";
import { useAuth } from "./auth-provider";

const NAV: { href: string; key: MessageKey }[] = [
  { href: "/home", key: "nav.home" },
  { href: "/find", key: "nav.find" },
  { href: "/decide", key: "nav.decide" },
  { href: "/pipeline", key: "nav.pipeline" },
  { href: "/stories", key: "nav.stories" },
  { href: "/learn", key: "nav.learn" },
  { href: "/setup", key: "nav.setup" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  return (
    <LocaleProvider value={profile?.language ?? "en"}>
      <Shell>{children}</Shell>
    </LocaleProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { user, signOutUser } = useAuth();
  const { t } = useT();
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-stone-50/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <Link href={user ? "/home" : "/"} className="shrink-0 font-semibold tracking-tight">
            JHG <span className="text-stone-500">Career Agent</span>
          </Link>
          {user && (
            <Suspense fallback={null}>
              <NavLinks />
            </Suspense>
          )}
          {user && (
            <button onClick={signOutUser} className="ml-auto shrink-0 text-sm text-stone-500 hover:text-stone-900">
              {t("app.signOut")}
            </button>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <footer className="border-t border-stone-200 px-4 py-6 text-center text-xs text-stone-500">
        {t("app.footer")}{" "}
        <a className="underline" href="https://github.com/career-ops-hq/career-ops" target="_blank" rel="noreferrer">
          github.com/career-ops-hq/career-ops
        </a>
      </footer>
    </>
  );
}

function NavLinks() {
  const pathname = usePathname();
  const { t } = useT();
  return (
    <nav className="flex gap-0.5 overflow-x-auto text-sm">
      {NAV.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          className={`whitespace-nowrap rounded-md px-2.5 py-1.5 ${pathname.startsWith(n.href) ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-200/60"}`}
        >
          {t(n.key)}
        </Link>
      ))}
    </nav>
  );
}

/** Gate for signed-in pages. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading, signIn } = useAuth();
  const { t } = useT();
  if (loading) return <p className="text-sm text-stone-500">{t("app.loading")}</p>;
  if (!user)
    return (
      <div className="card mx-auto max-w-md text-center">
        <p className="mb-4">{t("app.signInToContinue")}</p>
        <button className="btn-primary" onClick={signIn}>{t("app.signIn")}</button>
      </div>
    );
  return <>{children}</>;
}
