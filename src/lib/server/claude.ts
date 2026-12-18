import "server-only";
import { z } from "zod";
import { EvaluationSchema, type Evaluation, type Profile } from "@/lib/evaluation";
import { languageRule, profileBlock, SOURCE_RULES, structured } from "./ai";

export { MODEL } from "./ai";

// Stable system prompt (cached). Rules adapted from career-ops modes/_shared.md + oferta.md.
const SYSTEM = `You are a candid career advisor. You evaluate ONE job posting against ONE candidate's CV and preferences, so the candidate can decide whether the job is worth applying to.

Apply better to fewer. Signal over volume. A human decides; you advise.
${SOURCE_RULES}
If a requirement is not in the CV, say "Not in CV".

Scoring: rate five dimensions 1–5 (or null when the evidence is unknown — never default an unknown to 3):
- cv_match: skills, experience, proof points vs requirements.
- north_star: fit with the candidate's target roles.
- comp: stated pay vs the candidate's target and market (5 = top quartile). Unknown if no pay is stated and you can't infer it.
- culture: company size, stage, remote policy, stability, stated values.
- red_flags: 5 = no concerns, 1 = serious blockers.
Then decide ONE global_score (1.0–5.0, one decimal) holistically; it is not an average.
Score bands: 4.5+ strong apply, 4.0–4.4 apply, 3.0–3.9 maybe (don't apply without a reason), below 3.0 skip.
If the role violates a stated dealbreaker, set hard_stop to that dealbreaker (the score itself is unchanged).

Evidence per dimension: supported (traces to JD/CV text), partial (some inference), unknown (missing).
Confidence: low if the JD is too thin, CV match or north_star is unknown, or 2+ dimensions are unknown; high only if all five are supported; otherwise medium.

Posting legitimacy: flag vague duties, no company identity, pay-to-apply, unrealistic pay, requests for sensitive data.

Short sentences. No hype.`;

export async function evaluateJob(profile: Profile, jobText: string, jobUrl: string | null): Promise<Evaluation> {
  const user = `${profileBlock(profile)}

<job_posting${jobUrl ? ` url="${jobUrl}"` : ""}>
${jobText}
</job_posting>

Evaluate this posting for this candidate. ${languageRule(profile)}`;
  return structured(EvaluationSchema, SYSTEM, user, "medium");
}

/** career-ops `triage`: quick first-pass score from title/company/location only. */
export const TriageSchema = z.object({
  items: z.array(z.object({ id: z.string(), score: z.number().describe("1.0–5.0 quick fit"), reason: z.string().describe("max 12 words") })),
});

export async function triageListings(profile: Profile, items: { id: string; title: string; company: string; location: string }[]) {
  const sys = `You do a fast first-pass triage of job listings for one candidate, from title, company and location only. Score 1.0–5.0 how likely a full evaluation would recommend applying. 3.5+ means worth a full evaluation. Be strict about seniority, function and location fit vs the candidate's preferences. ${SOURCE_RULES}`;
  const user = `${profileBlock(profile)}

<listings>
${items.map((i) => `${i.id} | ${i.title} | ${i.company} | ${i.location || "?"}`).join("\n")}
</listings>

Return one item per listing id. ${languageRule(profile)}`;
  return structured(TriageSchema, sys, user, "low");
}
