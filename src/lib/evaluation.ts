import { z } from "zod";

/**
 * Evaluation contract, ported from career-ops `modes/_shared.md` (Scoring System)
 * and `modes/oferta.md` (Blocks A–G, condensed for the MVP).
 */

export const DIMENSIONS = ["cv_match", "north_star", "comp", "culture", "red_flags"] as const;

const evidence = z.enum(["supported", "partial", "unknown"]);

export const EvaluationSchema = z.object({
  company: z.string().describe("Hiring company name, or 'Unknown'"),
  role: z.string().describe("Job title as posted"),
  location: z.string().describe("Location and work model (remote/hybrid/onsite), or 'Unknown'"),
  global_score: z.number().describe("Holistic 1.0–5.0 score, one decimal"),
  verdict_summary: z.string().describe("2–3 sentences: should they apply, and why. Plain language."),
  dimensions: z.array(
    z.object({
      id: z.enum(DIMENSIONS),
      score: z.number().nullable().describe("1–5, or null when evidence is unknown"),
      evidence: evidence,
      note: z.string().describe("One sentence with the concrete reason"),
    }),
  ),
  requirements: z
    .array(
      z.object({
        requirement: z.string(),
        importance: z.enum(["must", "nice"]),
        match: z.enum(["strong", "partial", "gap"]),
        cv_evidence: z.string().describe("Quote or paraphrase from the CV, or 'Not in CV'"),
      }),
    )
    .describe("Key requirements from the JD, matched against the CV only"),
  gaps: z.array(
    z.object({
      gap: z.string(),
      mitigation: z.string().describe("How to address it honestly in the application or interview"),
    }),
  ),
  red_flags: z.array(z.string()).describe("Posting or company warnings; empty if none"),
  hard_stop: z.string().nullable().describe("A user dealbreaker that the role violates, else null"),
  posting_legitimacy: z.enum(["looks_legit", "some_concerns", "suspicious"]),
  confidence: z.enum(["high", "medium", "low"]),
  confidence_gaps: z.array(z.string()).describe("Up to 3 checks that could change the decision"),
  cv_tailoring: z.array(z.string()).describe("3–6 specific edits to make to the CV for this role, never inventing experience"),
  keywords: z.array(z.string()).describe("ATS keywords from the JD"),
});

export type Evaluation = z.infer<typeof EvaluationSchema>;

export type Band = "strong_apply" | "apply" | "maybe" | "skip";

/** Same cut-offs as career-ops `lib/score-action.mjs`. */
export function scoreBand(score: number, hardStop: string | null): Band {
  if (hardStop) return "skip";
  if (score >= 4.5) return "strong_apply";
  if (score >= 4.0) return "apply";
  if (score >= 3.0) return "maybe";
  return "skip";
}

/** Visual tone per band. Labels and advice live in src/i18n. */
export const BAND_COPY: Record<Band, { tone: string }> = {
  strong_apply: { tone: "emerald" },
  apply: { tone: "green" },
  maybe: { tone: "amber" },
  skip: { tone: "rose" },
};

export type TitleFilter = { positive: string[]; negative: string[] };

export type Profile = {
  name: string;
  cv: string;
  targetRoles: string;
  dealbreakers: string;
  compTarget: string;
  location: string;
  /** AI output language (ISO code). English only for now. */
  language?: string;
  /** career-ops portals.yml title_filter. `word:X` matches whole word only. */
  titleFilter?: TitleFilter;
  /** Run a scan every morning (Vercel cron). */
  autoScan?: boolean;
};
