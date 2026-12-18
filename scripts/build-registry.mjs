#!/usr/bin/env node
/**
 * Builds the company registry + starter list from a career-ops checkout.
 *   node scripts/build-registry.mjs /path/to/career-ops
 * Output:
 *   public/registry.json             [[name, ats, board, region], ...]  (searchable, ~24k boards)
 *   src/data/starter-companies.json  career-ops' curated tracked_companies on supported ATS
 * Registry data: "Employer registry by the career-ops contributors, CC BY 4.0,
 * https://github.com/career-ops-hq/career-ops".
 */
import fs from "node:fs";
import path from "node:path";
import * as yaml from "js-yaml";

const SUPPORTED = ["greenhouse", "ashby", "lever", "workable", "smartrecruiters", "recruitee"];
const root = process.argv[2];
if (!root) throw new Error("usage: node scripts/build-registry.mjs /path/to/career-ops");

export function parseBoardUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  const h = u.hostname.toLowerCase();
  const seg = u.pathname.split("/").filter(Boolean);
  if (/^(job-)?boards(\.eu)?\.greenhouse\.io$/.test(h) && seg[0] && seg[0] !== "embed")
    return { ats: "greenhouse", board: seg[0], region: h.includes(".eu.") ? "eu" : "us" };
  if (h === "boards-api.greenhouse.io" && seg[2]) return { ats: "greenhouse", board: seg[2], region: "us" };
  if (h === "jobs.ashbyhq.com" && seg[0]) return { ats: "ashby", board: seg[0] };
  if (h === "api.ashbyhq.com" && seg[2]) return { ats: "ashby", board: seg[2].split("?")[0] };
  if (/^jobs(\.eu)?\.lever\.co$/.test(h) && seg[0]) return { ats: "lever", board: seg[0], region: h.includes(".eu.") ? "eu" : "us" };
  if (/^api(\.eu)?\.lever\.co$/.test(h) && seg[2]) return { ats: "lever", board: seg[2], region: h.includes(".eu.") ? "eu" : "us" };
  if (h === "apply.workable.com" && seg[0] && seg[0] !== "api") return { ats: "workable", board: seg[0] };
  if (/^(careers|jobs)\.smartrecruiters\.com$/.test(h) && seg[0]) return { ats: "smartrecruiters", board: seg[0] };
  const rc = h.match(/^([a-z0-9-]+)\.recruitee\.com$/);
  if (rc) return { ats: "recruitee", board: rc[1] };
  return null;
}

// Registry
const rows = [];
for (const ats of SUPPORTED) {
  const dir = path.join(root, "employers/boards", ats);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".ndjson"))) {
    for (const line of fs.readFileSync(path.join(dir, f), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const r = JSON.parse(line);
      rows.push([r.name, r.ats, r.board, r.region === "eu" ? "eu" : ""]);
    }
  }
}
rows.sort((a, b) => a[0].localeCompare(b[0]));
fs.writeFileSync("public/registry.json", JSON.stringify(rows));

// Starter list (Santiago's curated tracked_companies from templates/portals.example.yml)
const portals = yaml.load(fs.readFileSync(path.join(root, "templates/portals.example.yml"), "utf8"));
const starter = [];
const seen = new Set();
for (const t of portals.tracked_companies ?? []) {
  const parsed = parseBoardUrl(t.api ?? "") ?? parseBoardUrl(t.careers_url ?? "");
  if (!parsed || !SUPPORTED.includes(parsed.ats)) continue;
  const key = `${parsed.ats}:${parsed.board.toLowerCase()}`;
  if (seen.has(key)) continue;
  seen.add(key);
  starter.push({ name: t.name, ats: parsed.ats, board: parsed.board, region: parsed.region === "eu" ? "eu" : "", careersUrl: t.careers_url });
}
fs.writeFileSync("src/data/starter-companies.json", JSON.stringify(starter, null, 1));

// Default title filter (career-ops example) as a fallback
fs.writeFileSync("src/data/default-title-filter.json", JSON.stringify(portals.title_filter ?? { positive: [], negative: [] }, null, 1));
console.log(`registry: ${rows.length} boards, starter: ${starter.length} companies`);
