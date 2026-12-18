/** Shared (client + server): detect a supported job board from a careers URL. */
export const SUPPORTED_ATS = ["greenhouse", "ashby", "lever", "workable", "smartrecruiters", "recruitee"] as const;
export type Ats = (typeof SUPPORTED_ATS)[number];
export type BoardRef = { ats: Ats; board: string; region?: string };

/** Detects a supported board from any careers URL a user pastes. */
export function parseBoardUrl(raw: string): BoardRef | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const h = u.hostname.toLowerCase();
  const seg = u.pathname.split("/").filter(Boolean);
  if (/^(job-)?boards(\.eu)?\.greenhouse\.io$/.test(h)) {
    const board = seg[0] === "embed" ? u.searchParams.get("for") : seg[0];
    return board ? { ats: "greenhouse", board, region: h.includes(".eu.") ? "eu" : "" } : null;
  }
  if (h === "jobs.ashbyhq.com" && seg[0]) return { ats: "ashby", board: decodeURIComponent(seg[0]) };
  if (/^jobs(\.eu)?\.lever\.co$/.test(h) && seg[0]) return { ats: "lever", board: seg[0], region: h.includes(".eu.") ? "eu" : "" };
  if (h === "apply.workable.com" && seg[0]) return { ats: "workable", board: seg[0] };
  if (/^(careers|jobs)\.smartrecruiters\.com$/.test(h) && seg[0]) return { ats: "smartrecruiters", board: seg[0] };
  const rc = h.match(/^([a-z0-9-]+)\.recruitee\.com$/);
  if (rc) return { ats: "recruitee", board: rc[1] };
  return null;
}

