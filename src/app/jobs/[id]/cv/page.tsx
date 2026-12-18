"use client";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { RequireAuth } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { useT } from "@/i18n";
import { useArtifact } from "@/lib/client/data";

function H({ children }: { children: string }) {
  return <h2 className="mt-4 border-b border-black pb-0.5 text-[11pt] font-bold uppercase">{children}</h2>;
}

/** Single-column, text-only layout: parses cleanly in ATS (career-ops pdf.md ATS rules). */
function PrintableCv() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { t } = useT();
  const a = useArtifact(user?.uid, id, "tailored_cv");
  if (a === undefined) return <p className="text-sm text-stone-500">{t("app.loading")}</p>;
  if (!a || a.kind !== "cv") return <p>Not found.</p>;
  const cv = a.cv;
  return (
    <div>
      <div className="no-print mb-4 flex justify-center">
        <button className="btn-primary" onClick={() => window.print()}>{t("job.cv.pdf")}</button>
      </div>
      <article className="cv-page mx-auto max-w-[8.5in] bg-white p-[0.6in] text-[10.5pt] leading-snug text-black shadow print:p-0 print:shadow-none"
        style={{ fontFamily: '"Liberation Sans", "Helvetica Neue", Arial, "DejaVu Sans", sans-serif' }}>
        <h1 className="text-[18pt] font-bold">{cv.name}</h1>
        <p className="font-semibold">{cv.headline}</p>
        <p>{cv.contact.join(" | ")}</p>
        <H>Summary</H>
        <p>{cv.summary}</p>
        <H>Skills</H>
        <ul>{cv.skills.map((s) => <li key={s.group}><b>{s.group}:</b> {s.items.join(", ")}</li>)}</ul>
        <H>Experience</H>
        {cv.experience.map((e, i) => (
          <section key={i} className="mt-2">
            <p><b>{e.title}</b>, {e.company} <span className="float-right">{e.dates}</span></p>
            <p className="italic">{e.location}</p>
            <ul className="list-disc pl-5">{e.bullets.map((b, j) => <li key={j}>{b}</li>)}</ul>
          </section>
        ))}
        {cv.education.length > 0 && (
          <>
            <H>Education</H>
            <ul>{cv.education.map((e, i) => <li key={i}>{e.degree}, {e.school} <span className="float-right">{e.dates}</span></li>)}</ul>
          </>
        )}
        {cv.extras.map((x) => (
          <section key={x.heading}>
            <H>{x.heading}</H>
            <ul className="list-disc pl-5">{x.items.map((i, j) => <li key={j}>{i}</li>)}</ul>
          </section>
        ))}
      </article>
    </div>
  );
}

export default function CvPage() {
  return (
    <RequireAuth>
      <Suspense fallback={null}>
        <PrintableCv />
      </Suspense>
    </RequireAuth>
  );
}
