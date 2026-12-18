/**
 * The user journey and pipeline model.
 * Statuses mirror career-ops `templates/states.yml`; follow-up cadence mirrors
 * `followup-cadence.mjs` DEFAULT_CADENCE.
 */

export const STATUSES = [
  "Evaluated",
  "Speculative",
  "Applied",
  "Responded",
  "Assessment",
  "Interview",
  "Offer",
  "Hired",
  "Rejected",
  "Discarded",
  "Skip",
] as const;
export type Status = (typeof STATUSES)[number];

/** Journey stages, in the order a user moves through them. */
export const STAGES = ["setup", "find", "decide", "apply", "interview", "track", "learn"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_HREF: Record<Stage, string> = {
  setup: "/setup",
  find: "/find",
  decide: "/decide",
  apply: "/pipeline?stage=apply",
  interview: "/pipeline?stage=interview",
  track: "/pipeline",
  learn: "/learn",
};

/** Board columns (Track). Each status belongs to exactly one. */
export const BOARD_COLUMNS = [
  { id: "decide", statuses: ["Evaluated"] },
  { id: "apply", statuses: ["Speculative", "Applied", "Responded"] },
  { id: "interview", statuses: ["Assessment", "Interview", "Offer"] },
  { id: "closed", statuses: ["Hired", "Rejected", "Discarded", "Skip"] },
] as const satisfies readonly { id: string; statuses: readonly Status[] }[];
export type BoardColumn = (typeof BOARD_COLUMNS)[number]["id"];

export function columnOf(status: Status): BoardColumn {
  return BOARD_COLUMNS.find((c) => (c.statuses as readonly Status[]).includes(status))?.id ?? "decide";
}

export const CADENCE = {
  appliedFirst: 7,
  appliedSubsequent: 7,
  appliedMaxFollowups: 2,
  respondedInitial: 1,
  respondedSubsequent: 3,
  interviewThankYou: 1,
};

const DAY = 86_400_000;

/**
 * Days until (negative = overdue) the next follow-up for a job, or null when none is due.
 * `since` = when the job entered its current status; `followups` = follow-ups already sent in that status.
 */
export function followUpDue(status: Status, since: Date | null, followups: number, now = new Date()): number | null {
  if (!since) return null;
  const age = (now.getTime() - since.getTime()) / DAY;
  let waitDays: number | null = null;
  if (status === "Applied") {
    if (followups >= CADENCE.appliedMaxFollowups) return null;
    waitDays = CADENCE.appliedFirst + followups * CADENCE.appliedSubsequent;
  } else if (status === "Responded") {
    waitDays = followups === 0 ? CADENCE.respondedInitial : CADENCE.respondedInitial + followups * CADENCE.respondedSubsequent;
  } else if (status === "Interview") {
    if (followups >= 1) return null;
    waitDays = CADENCE.interviewThankYou;
  }
  return waitDays === null ? null : Math.round(waitDays - age);
}

export const AI_LANGUAGES: Record<string, string> = { en: "English" };
