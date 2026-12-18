# JHG Career Agent

A hosted web version of [career-ops](https://github.com/career-ops-hq/career-ops) (MIT), organised as one guided journey: **Set up → Find → Decide → Apply → Interview & offer → Track → Learn**. Next.js on Vercel, Firebase (Auth + Firestore) as the backend, and the Claude API for every AI feature.

Why it's built this way, and how we measure it: see [LEAN-UX.md](LEAN-UX.md).

> Naming: career-ops' [trademark policy](https://github.com/career-ops-hq/career-ops/blob/main/TRADEMARK.md) doesn't allow "career-ops" in product names. "Based on career-ops" attribution is fine. The company registry is CC BY 4.0 (attribution in the footer).

## Architecture

```
Browser (Next.js client pages, live Firestore listeners)
  ├─ Firebase Auth (Google)
  ├─ Firestore (client SDK, firestore.rules)
  │    users/{uid}                         profile: CV, preferences, title filter, autoScan
  │    users/{uid}/companies/{id}          boards to scan (seeded with career-ops' 126 curated)
  │    users/{uid}/inbox/{id}              scanned jobs + ghost flags + quick score
  │    users/{uid}/evaluations/{id}        pipeline jobs (status, notes, follow-ups)
  │       └ artifacts/{task}               tailored CV, cover letter, prep pack…
  │    users/{uid}/stories/{id}            STAR+R story bank
  │    users/{uid}/insights/{task}         patterns, skill gaps, compare…
  │    events/{id}                         analytics for the Lean UX hypotheses
  └─ API routes (Bearer Firebase ID token, firebase-admin)
       POST /api/evaluate   job link/text/inbox item → ATS API or page fetch → Claude
       POST /api/ai         {task, jobId?, input} → one career-ops mode (src/lib/server/tasks.ts)
       POST /api/scan       seed starter list | scan public ATS APIs (no AI cost)
       GET  /api/cron/scan  daily scan for users with autoScan (Vercel Cron, CRON_SECRET)
```

| Folder | What's there |
|---|---|
| `src/lib/server/tasks.ts` | Every AI mode: CV import, titles, triage, compare, tailored CV, cover letter, outreach, answers, ATS check, company research, interview prep, debrief, offer review, negotiation, follow-up, story bank, pitch (gambit), patterns, upskill, training, project |
| `src/lib/server/ai.ts` | Claude client, guardrails ported from career-ops `_shared.md` / `_writing.md`, daily quota |
| `src/lib/server/ats.ts`, `scan.ts` | Six ATS adapters, title filter (`word:` support), dedupe, repost/age/talent-pool flags |
| `src/lib/journey.ts` | career-ops states, journey stages, follow-up cadence |
| `src/i18n/en.ts` | All UI copy (add a language = add one file) |
| `scripts/build-registry.mjs` | Rebuilds `public/registry.json` and the starter list from a career-ops checkout |

## Setup

1. **Environment.** Copy `.env.example` to `.env.local`. `FIREBASE_PRIVATE_KEY_BASE64` is the service account's `private_key`, base64-encoded:
   ```bash
   node -e 'process.stdout.write(Buffer.from(require("./service-account.json").private_key).toString("base64"))'
   ```
   Add `ANTHROPIC_API_KEY` (Claude Console → API keys). If the key isn't scoped to a workspace, also set `ANTHROPIC_WORKSPACE_ID`. Set `CRON_SECRET` to a random string (protects the daily scan). Optional: `DAILY_AI_LIMIT` (default 40).
2. **Firebase console** (project `jog-global-app-v3`):
   - Authentication → Sign-in method → enable **Google**.
   - Authentication → Settings → Authorized domains → add your Vercel domain(s).
   - Firestore must exist (it does).
3. **Deploy the security rules** (required: without them the client can't read or write):
   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```
4. **Run locally:**
   ```bash
   npm run dev
   ```

## Deploy to Vercel

1. Import the repo in Vercel (framework: Next.js).
2. Add every variable from `.env.example` under Project → Settings → Environment Variables. Mark `FIREBASE_PRIVATE_KEY_BASE64` and `ANTHROPIC_API_KEY` as **Sensitive**.
3. AI routes set `maxDuration = 300` (web research can take 1–3 min). That needs Fluid Compute (the default on new projects). `vercel.json` schedules the daily scan at 11:00 UTC.
4. Add the Vercel domain to Firebase Auth's authorized domains.

## Measuring the hypotheses

Events in Firestore `events` (`{uid, type, props, at}`) map to the hypotheses in LEAN-UX.md: `sign_in`, `session_start`, `profile_created`, `cv_imported`, `scan_completed`, `company_added`, `inbox_dismissed`, `batch_check`, `evaluation_requested`, `evaluation_completed`, `evaluation_failed`, `report_viewed`, `job_tab`, `verdict_feedback`, `ai_task_requested`, `ai_task_completed` (`props.task`), `status_changed`, `followup_sent`. Query them in the Firebase console, or export them to BigQuery.

## Updating the company registry

```bash
git clone --depth 1 https://github.com/career-ops-hq/career-ops /tmp/career-ops
node scripts/build-registry.mjs /tmp/career-ops
```
