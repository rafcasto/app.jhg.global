import { z } from "zod";

export const TailoredCvSchema = z.object({
  name: z.string(),
  headline: z.string().describe("Target title line, e.g. 'Senior Product Manager, Growth'"),
  contact: z.array(z.string()).describe("Email, phone, city, LinkedIn, portfolio: only what is in the CV"),
  summary: z.string().describe("3–4 lines, keyword-dense, no first person"),
  skills: z.array(z.object({ group: z.string(), items: z.array(z.string()) })),
  experience: z.array(
    z.object({
      title: z.string(),
      company: z.string(),
      location: z.string(),
      dates: z.string(),
      bullets: z.array(z.string()),
    }),
  ),
  education: z.array(z.object({ degree: z.string(), school: z.string(), dates: z.string() })),
  extras: z.array(z.object({ heading: z.string(), items: z.array(z.string()) })).describe("Certifications, projects, languages: only if in the CV"),
  keywords_used: z.array(z.string()).describe("JD keywords this CV now covers"),
  keywords_missing: z.array(z.string()).describe("JD keywords the CV can't honestly cover"),
});
export type TailoredCv = z.infer<typeof TailoredCvSchema>;

/** Phrases career-ops blocks unless already in the candidate's own CV (cv-voice.mjs BANNED_PHRASES). */
export const BANNED_PHRASES = [
  "passionate about", "results-oriented", "results-driven", "proven track record", "leveraged", "leveraging", "leverage",
  "spearheaded", "spearheading", "spearhead", "facilitated", "facilitating", "synergies", "synergy", "cutting-edge",
  "cutting edge", "in today's fast-paced world", "demonstrated ability to", "best practices", "significant impact",
  "measurable impact", "orchestrated", "championed", "utilized", "delve", "tapestry", "pivotal",
];

export function cvText(cv: TailoredCv): string {
  return [
    cv.headline,
    cv.summary,
    ...cv.skills.flatMap((s) => s.items),
    ...cv.experience.flatMap((e) => [e.title, e.company, e.dates, ...e.bullets]),
    ...cv.education.flatMap((e) => [e.degree, e.school, e.dates]),
    ...cv.extras.flatMap((x) => x.items),
  ].join("\n");
}

const norm = (s: string) => s.toLowerCase().replace(/[\u2010-\u2015\u2212]/g, "-").replace(/,(?=\d{3})/g, "");

/**
 * Lightweight version of career-ops verify-cv-facts: every number in the generated text
 * (percentages, money, counts, years) must also appear in the source CV.
 */
export function checkFacts(generated: string, source: string): { unverifiedNumbers: string[]; bannedPhrases: string[] } {
  const src = norm(source);
  const gen = norm(generated);
  const numbers = new Set(gen.match(/[$€£]?\d+(?:\.\d+)?\s?(?:%|k|m|x|\+)?/g) ?? []);
  const unverifiedNumbers = [...numbers]
    .map((n) => n.trim())
    .filter((n) => {
      const core = n.replace(/[$€£%kmx+\s]/g, "");
      return core.length > 0 && !src.includes(core);
    });
  const bannedPhrases = BANNED_PHRASES.filter((p) => gen.includes(p) && !src.includes(p));
  return { unverifiedNumbers: [...new Set(unverifiedNumbers)], bannedPhrases };
}

export function cvToMarkdown(cv: TailoredCv): string {
  const lines = [`# ${cv.name}`, `**${cv.headline}**`, cv.contact.join(" | "), "", "## Summary", cv.summary, "", "## Skills"];
  for (const s of cv.skills) lines.push(`- **${s.group}:** ${s.items.join(", ")}`);
  lines.push("", "## Experience");
  for (const e of cv.experience) {
    lines.push(`### ${e.title}, ${e.company}`, `${e.location} | ${e.dates}`);
    for (const b of e.bullets) lines.push(`- ${b}`);
    lines.push("");
  }
  if (cv.education.length) {
    lines.push("## Education");
    for (const e of cv.education) lines.push(`- ${e.degree}, ${e.school} (${e.dates})`);
    lines.push("");
  }
  for (const x of cv.extras) {
    lines.push(`## ${x.heading}`);
    for (const i of x.items) lines.push(`- ${i}`);
    lines.push("");
  }
  return lines.join("\n");
}

const tex = (s: string) =>
  s
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([&%$#_{}])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}")
    .replace(/[\u2013\u2014]/g, "--");

/** Overleaf-ready LaTeX (single column, ATS-parseable), in the spirit of career-ops cv-template.tex. */
export function cvToLatex(cv: TailoredCv): string {
  const out = [
    "\\documentclass[10.5pt,letterpaper]{article}",
    "\\usepackage[margin=0.7in]{geometry}",
    "\\usepackage[hidelinks]{hyperref}",
    "\\usepackage{enumitem}",
    "\\setlist[itemize]{leftmargin=*,topsep=2pt,itemsep=1pt}",
    "\\pagestyle{empty}",
    "\\setlength{\\parindent}{0pt}",
    "\\newcommand{\\cvsection}[1]{\\vspace{8pt}{\\large\\bfseries #1}\\\\[-6pt]\\rule{\\linewidth}{0.4pt}\\vspace{2pt}}",
    "\\begin{document}",
    `{\\LARGE\\bfseries ${tex(cv.name)}}\\\\`,
    `${tex(cv.headline)}\\\\`,
    `${cv.contact.map(tex).join(" \\textbar{} ")}`,
    "\\cvsection{Summary}",
    tex(cv.summary),
    "\\cvsection{Skills}",
    "\\begin{itemize}",
    ...cv.skills.map((s) => `\\item \\textbf{${tex(s.group)}:} ${s.items.map(tex).join(", ")}`),
    "\\end{itemize}",
    "\\cvsection{Experience}",
  ];
  for (const e of cv.experience) {
    out.push(`\\textbf{${tex(e.title)}}, ${tex(e.company)} \\hfill ${tex(e.dates)}\\\\`, `\\textit{${tex(e.location)}}`, "\\begin{itemize}", ...e.bullets.map((b) => `\\item ${tex(b)}`), "\\end{itemize}");
  }
  if (cv.education.length) {
    out.push("\\cvsection{Education}", "\\begin{itemize}", ...cv.education.map((e) => `\\item ${tex(e.degree)}, ${tex(e.school)} \\hfill ${tex(e.dates)}`), "\\end{itemize}");
  }
  for (const x of cv.extras) out.push(`\\cvsection{${tex(x.heading)}}`, "\\begin{itemize}", ...x.items.map((i) => `\\item ${tex(i)}`), "\\end{itemize}");
  out.push("\\end{document}");
  return out.join("\n");
}
