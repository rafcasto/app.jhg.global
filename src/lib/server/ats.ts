import "server-only";
import { parseBoardUrl } from "@/lib/board-url";

export { parseBoardUrl };

/**
 * Public, no-auth job-board APIs (the same zero-token sources career-ops' scanner uses).
 * Only the six ATS below are supported; everything else falls back to pasting a link.
 */
import { SUPPORTED_ATS, type Ats, type BoardRef } from "@/lib/board-url";

export { SUPPORTED_ATS, type Ats, type BoardRef };

export type Listing = {
  jobId: string;
  title: string;
  url: string;
  location: string;
  publishedAt: string | null;
  comp?: string | null;
};

const UA = "Mozilla/5.0 (compatible; JHG-Career-Agent/0.1; +https://github.com/career-ops-hq/career-ops)";
const SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

async function getJson<T>(url: string, timeoutMs = 10_000): Promise<T> {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
  if (res.status === 404 || res.status === 410) throw new BoardError("gone", `${res.status}`);
  if (!res.ok) throw new BoardError("http", `${res.status}`);
  return (await res.json()) as T;
}

export class BoardError extends Error {
  constructor(public kind: "gone" | "http" | "invalid", message: string) {
    super(message);
  }
}

function check(ref: BoardRef) {
  if (!SUPPORTED_ATS.includes(ref.ats) || !SLUG_RE.test(ref.board)) throw new BoardError("invalid", "unsupported board");
}

const enc = encodeURIComponent;

export async function listJobs(ref: BoardRef): Promise<Listing[]> {
  check(ref);
  const b = enc(ref.board);
  switch (ref.ats) {
    case "greenhouse": {
      const d = await getJson<{ jobs: { id: number; title: string; absolute_url: string; location?: { name?: string }; first_published?: string; updated_at?: string }[] }>(
        `https://boards-api.greenhouse.io/v1/boards/${b}/jobs`,
      );
      return d.jobs.map((j) => ({ jobId: String(j.id), title: j.title, url: j.absolute_url, location: j.location?.name ?? "", publishedAt: j.first_published ?? j.updated_at ?? null }));
    }
    case "ashby": {
      const d = await getJson<{ jobs: { id: string; title: string; jobUrl: string; location?: string; isRemote?: boolean; publishedAt?: string; isListed?: boolean; compensation?: { compensationTierSummary?: string } }[] }>(
        `https://api.ashbyhq.com/posting-api/job-board/${b}?includeCompensation=true`,
      );
      return d.jobs
        .filter((j) => j.isListed !== false)
        .map((j) => ({ jobId: j.id, title: j.title, url: j.jobUrl, location: [j.location, j.isRemote ? "Remote" : ""].filter(Boolean).join(" · "), publishedAt: j.publishedAt ?? null, comp: j.compensation?.compensationTierSummary ?? null }));
    }
    case "lever": {
      const host = ref.region === "eu" ? "api.eu.lever.co" : "api.lever.co";
      const d = await getJson<{ id: string; text: string; hostedUrl: string; categories?: { location?: string }; workplaceType?: string; createdAt?: number }[]>(
        `https://${host}/v0/postings/${b}?mode=json`,
      );
      return d.map((j) => ({ jobId: j.id, title: j.text, url: j.hostedUrl, location: [j.categories?.location, j.workplaceType].filter(Boolean).join(" · "), publishedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null }));
    }
    case "workable": {
      const d = await getJson<{ jobs: { shortcode: string; title: string; url?: string; shortlink?: string; city?: string; country?: string; telecommuting?: boolean; published_on?: string }[] }>(
        `https://apply.workable.com/api/v1/widget/accounts/${b}`,
      );
      return d.jobs.map((j) => ({ jobId: j.shortcode, title: j.title, url: j.url ?? j.shortlink ?? `https://apply.workable.com/${b}/j/${j.shortcode}/`, location: [j.city, j.country, j.telecommuting ? "Remote" : ""].filter(Boolean).join(", "), publishedAt: j.published_on ?? null }));
    }
    case "smartrecruiters": {
      const out: Listing[] = [];
      for (let offset = 0; offset < 500; offset += 100) {
        const d = await getJson<{ totalFound: number; content: { id: string; name: string; releasedDate?: string; location?: { city?: string; country?: string; remote?: boolean } }[] }>(
          `https://api.smartrecruiters.com/v1/companies/${b}/postings?limit=100&offset=${offset}&status=PUBLIC`,
        );
        out.push(...d.content.map((j) => ({ jobId: j.id, title: j.name, url: `https://jobs.smartrecruiters.com/${b}/${enc(j.id)}`, location: [j.location?.city, j.location?.country, j.location?.remote ? "Remote" : ""].filter(Boolean).join(", "), publishedAt: j.releasedDate ?? null })));
        if (offset + 100 >= d.totalFound) break;
      }
      return out;
    }
    case "recruitee": {
      if (!/^[a-z0-9-]+$/.test(ref.board)) throw new BoardError("invalid", "bad slug");
      const d = await getJson<{ offers: { id: number; title: string; careers_url: string; location?: string; remote?: boolean; published_at?: string }[] }>(
        `https://${ref.board}.recruitee.com/api/offers/`,
      );
      return d.offers.map((j) => ({ jobId: String(j.id), title: j.title, url: j.careers_url, location: [j.location, j.remote ? "Remote" : ""].filter(Boolean).join(" · "), publishedAt: j.published_at ?? null }));
    }
  }
}

export function htmlToText(html: string): string {
  return html
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|ul|ol)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

/**
 * Full job description through the ATS API. Doubles as a liveness check:
 * throws BoardError("gone") when the posting is closed.
 */
export async function fetchJobDescription(ref: BoardRef, jobId: string): Promise<string> {
  check(ref);
  const b = enc(ref.board);
  const id = enc(jobId);
  switch (ref.ats) {
    case "greenhouse": {
      const d = await getJson<{ title: string; content: string; location?: { name?: string } }>(`https://boards-api.greenhouse.io/v1/boards/${b}/jobs/${id}`);
      return `${d.title}\n${d.location?.name ?? ""}\n\n${htmlToText(d.content)}`;
    }
    case "ashby": {
      const d = await getJson<{ jobs: { id: string; title: string; location?: string; descriptionPlain?: string; descriptionHtml?: string; compensation?: { compensationTierSummary?: string } }[] }>(
        `https://api.ashbyhq.com/posting-api/job-board/${b}?includeCompensation=true`,
      );
      const j = d.jobs.find((x) => x.id === jobId);
      if (!j) throw new BoardError("gone", "not listed");
      return `${j.title}\n${j.location ?? ""}\n${j.compensation?.compensationTierSummary ?? ""}\n\n${j.descriptionPlain ?? htmlToText(j.descriptionHtml ?? "")}`;
    }
    case "lever": {
      const host = ref.region === "eu" ? "api.eu.lever.co" : "api.lever.co";
      const d = await getJson<{ text: string; descriptionPlain?: string; additionalPlain?: string; lists?: { text: string; content: string }[]; categories?: { location?: string }; salaryRange?: { min?: number; max?: number; currency?: string } }>(
        `https://${host}/v0/postings/${b}/${id}`,
      );
      const lists = (d.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`).join("\n\n");
      const pay = d.salaryRange ? `Salary: ${d.salaryRange.min ?? "?"}–${d.salaryRange.max ?? "?"} ${d.salaryRange.currency ?? ""}` : "";
      return `${d.text}\n${d.categories?.location ?? ""}\n${pay}\n\n${d.descriptionPlain ?? ""}\n\n${lists}\n\n${d.additionalPlain ?? ""}`;
    }
    case "workable": {
      const d = await getJson<{ title: string; description?: string; requirements?: string; benefits?: string; location?: { city?: string; country?: string } }>(
        `https://apply.workable.com/api/v2/accounts/${b}/jobs/${id}`,
      );
      return `${d.title}\n${[d.location?.city, d.location?.country].filter(Boolean).join(", ")}\n\n${htmlToText([d.description, d.requirements, d.benefits].filter(Boolean).join("\n"))}`;
    }
    case "smartrecruiters": {
      const d = await getJson<{ name: string; active?: boolean; jobAd?: { sections?: Record<string, { title?: string; text?: string }> }; location?: { city?: string; country?: string } }>(
        `https://api.smartrecruiters.com/v1/companies/${b}/postings/${id}`,
      );
      if (d.active === false) throw new BoardError("gone", "inactive");
      const sections = Object.values(d.jobAd?.sections ?? {}).map((s) => `${s.title ?? ""}\n${htmlToText(s.text ?? "")}`).join("\n\n");
      return `${d.name}\n${[d.location?.city, d.location?.country].filter(Boolean).join(", ")}\n\n${sections}`;
    }
    case "recruitee": {
      const d = await getJson<{ offers: { id: number; title: string; location?: string; description?: string; requirements?: string }[] }>(`https://${ref.board}.recruitee.com/api/offers/`);
      const j = d.offers.find((x) => String(x.id) === jobId);
      if (!j) throw new BoardError("gone", "not listed");
      return `${j.title}\n${j.location ?? ""}\n\n${htmlToText(`${j.description ?? ""}\n${j.requirements ?? ""}`)}`;
    }
  }
}

/** Job id from a posting URL on a supported board (for pasted links). */
export function parseJobUrl(raw: string): (BoardRef & { jobId: string }) | null {
  const ref = parseBoardUrl(raw);
  if (!ref) return null;
  const u = new URL(raw);
  const seg = u.pathname.split("/").filter(Boolean);
  const after = (marker: string) => {
    const i = seg.indexOf(marker);
    return i >= 0 ? seg[i + 1] : undefined;
  };
  let jobId: string | undefined;
  if (ref.ats === "greenhouse") jobId = after("jobs") ?? u.searchParams.get("gh_jid") ?? undefined;
  else if (ref.ats === "ashby" || ref.ats === "lever") jobId = seg[1];
  else if (ref.ats === "workable") jobId = after("j");
  else if (ref.ats === "smartrecruiters") jobId = seg[1]?.split("-")[0];
  // recruitee posting URLs use slugs, not ids: fall back to fetching the page.
  return jobId ? { ...ref, jobId } : null;
}
