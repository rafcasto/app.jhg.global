# Lean UX canvas: JHG Career Agent (web version of career-ops)

> We're not asking "how do we port 40+ CLI modes?" We're asking **"which jobs do members actually hire this app for, and does it change how they search?"**

**Decision on record (product owner, Dec 2026):** build every career-ops job-to-be-done now, as one guided journey. This canvas doesn't reopen that decision (Lean UX: name constraints honestly). Instead, every stage ships with a hypothesis and an event, so the data shows which stages earn their place and which to simplify or cut.

## 1. Business problem

career-ops works, but it needs a terminal, Node, and an AI CLI subscription. Most JobHackers members won't do that, and the project itself runs a waitlist for a web version. We're offering the full career-ops loop as a guided web journey for the JobHackers Global community. Success means members apply to fewer, better-fit jobs and get more interviews and offers per application.

## 2. The journey (one loop, seven stages)

The home screen shows these stages as cards, each with a count and one "next best action". Every job card moves left to right through the pipeline board, so the pipeline *is* the journey.

| # | Stage | Job to be done ("help me…") | career-ops modes | Where in the app | Key events |
|---|---|---|---|---|---|
| 1 | **Set up** | …not repeat myself | `interview`, `intake` (PDF import), `titles` | `/setup`: CV upload, preferences, title filter, daily scan | `profile_created`, `cv_imported` |
| 2 | **Find** | …see jobs worth a look and spot fakes | `scan` (Greenhouse, Ashby, Lever, Workable, SmartRecruiters, Recruitee public APIs), `triage`, `gambit`, repost/age/talent-pool flags, dead-board detection | `/find`: New jobs, Companies (126 curated + 23,597-board registry search), Pitch a company | `scan_completed`, `ai_task_completed{triage}`, `inbox_dismissed`, `company_added` |
| 3 | **Decide** | …know whether a job is worth my evening | `oferta` (A–G condensed), `ofertas` (compare), `batch`, liveness check, Block G legitimacy | `/decide`, Find → "Check fit", `/jobs/[id]` Verdict tab | `evaluation_completed`, `verdict_feedback`, `batch_check` |
| 4 | **Apply** | …apply well, without lying | `pdf`/`text`/`latex` (tailored CV + fact check), `cover`, `apply` (form answers), `contacto`/`email`, `ats`, `deep` | Job → Apply kit | `ai_task_completed{tailored_cv,cover_letter,…}`, `status_changed{to:Applied}` |
| 5 | **Interview & offer** | …show up prepared and negotiate | `interview-prep` (web research), story bank (STAR+R), debrief + `interview-redflag`, `offer-prep`, negotiation | Job → Interview & offer, `/stories` | `ai_task_completed{interview_prep,debrief,offer_review,negotiation}` |
| 6 | **Track** | …not let anything slip | `tracker` (career-ops states), `followup` (7/7/2 cadence), `outcome` | `/pipeline` board + table, Job → Follow-up & notes, home "Do next" | `status_changed`, `followup_sent` |
| ↺ | **Learn** | …get better with every no | `patterns`, `upskill`, `calibrate`, `titles`, `training`, `project` | `/learn` | `ai_task_completed{patterns,upskill,…}` |

Guardrails carried over from career-ops in every stage: a human decides and sends (nothing is ever submitted), never invent facts (every number in a tailored CV is checked against the CV), the career-ops banned-phrase list applies to every draft, job pages are treated as untrusted data, and the 4.0 apply bar is shown wherever someone is about to apply.

## 3. Proto-persona (validate in interviews, then replace)

**"Evening applicant" Ana**, a mid-career professional in the JobHackers community, either job hunting while employed or recently laid off. She applies at night and spends 45–90 min per tailored application. She's not technical. Her pain is applying into silence and not knowing where to put her effort. Her fear is an AI that makes things up on her CV or leaks it.

## 4. Assumptions, ranked by risk × uncertainty

| # | Assumption | Risk if wrong | Uncertainty |
|---|---|---|---|
| A1 | Members will put their CV in a cloud app (career-ops' promise is local-first) | High | High |
| A2 | A guided seven-stage journey is easier to follow than career-ops' mode menu, not harder | High | High |
| A3 | Members act on the verdict: they skip low scores and apply to high ones | High | High |
| A4 | Company scanning surfaces relevant jobs for *this* community (the curated list leans AI/tech, US/EU) | High | High |
| A5 | Drafts (CV, cover letter, answers) are trusted enough to send after light edits | Medium | High |
| A6 | Interview and offer tools get used. Few members reach those stages, so expect low volume | Medium | Medium |
| A7 | AI cost per member stays sustainable (daily cap of 40 actions) | Medium | Low (measurable) |
| A8 | English-only is fine for the first 4–6 months | Medium | Medium |

## 5. Hypotheses, with pass/fail criteria committed up front

| ID | We believe… | Signal | Pass | Fail → do this |
|---|---|---|---|---|
| H1 Trust | ≥ 60 % of sign-ins save a CV, because the privacy promise appears right where we ask for it | `profile_created` ÷ `sign_in` | ≥ 60 % of the first 30 | < 40 %: test a no-storage mode |
| H2 Journey | ≥ 50 % of new users reach their first verdict in their first session, guided by "Do next" | first `evaluation_completed` within 1 h of `profile_created` | ≥ 50 % | < 30 %: cut setup to the CV only, move titles to Find |
| H3 Verdict | ≥ 70 % 👍 on "Does this verdict match your gut?" | `verdict_feedback` | ≥ 70 % of ≥ 50 ratings | < 55 %: read the 👎 reports, compare with the full CLI evaluation |
| H4 Behaviour | < 20 % of Skip/Maybe jobs get applied to, and ≥ 40 % of Apply jobs do | `status_changed{to:Applied}` by band | both | review the copy and placement of the apply bar |
| H5 Discovery | ≥ 30 % of evaluations come from Find (scan) instead of pasted links | `evaluation_completed.props.source = inbox` | ≥ 30 % after 4 weeks | < 15 %: rebuild the starter list with JobHackers' own target companies (LATAM, remote-first) |
| H6 Ghost flags | Flagged jobs get dismissed more often than unflagged ones | `inbox_dismissed` by flag | 1.5× | no difference: drop the flags that don't change behaviour |
| H7 Drafts | ≥ 50 % of jobs moved to Applied have a tailored CV or cover letter | `ai_task_completed{tailored_cv,cover_letter}` before `Applied` | ≥ 50 % | < 25 %: interview 5 members about why they skip drafts |
| H8 Prep | ≥ 60 % of jobs reaching Interview get a prep pack | `interview_prep` per Interview job | ≥ 60 % | < 30 %: make prep the default action when status becomes Interview |
| H9 Follow-up | Overdue follow-ups get acted on within 3 days in ≥ 50 % of cases | `followup_sent` vs the cadence | ≥ 50 % | add an email reminder |
| H10 Learn | ≥ 25 % of users with 5+ jobs open a Learn insight | `ai_task_completed{patterns,upskill}` | ≥ 25 % | fold Learn into the home screen instead |

## 6. Experiments (cheapest first)

| Week | Experiment | Answers |
|---|---|---|
| 0 | Soft launch in the JobHackers Circle to 20–30 members | H1, H2, H5 |
| 1 | 5 × 30-min "Testing Thursday" sessions: members run the journey on a real search, thinking aloud. Watch for the moment they get lost | A2, H2, H3 |
| 2–4 | Read the events weekly. Each week, keep one experiment log entry: what we tested, what we learned, what we cut | H3–H10 |
| 4 | **Cut review**: any stage whose hypothesis failed gets simplified or removed, not just pushed to later | all |
| 4–6 | Starter list experiment: swap in 50 companies JobHackers members actually target and compare relevance (H5) | A4 |

## 7. Internationalisation readiness (second language in 4–6 months)

- All UI copy lives in `src/i18n/en.ts`. A new language means one new file with the same shape, enforced by TypeScript.
- AI output follows `profile.language` (`languageRule()` in every prompt), so CVs, letters and prep packs come out in the user's language.
- Dates and relative times use `Intl`. No string concatenation in the UI.
- Still to do when the language lands: a language picker in Setup, and checking the banned-phrase list in that language.

## 8. Lean UX score: 7/10

The score dropped from 8 because building every stage at once is a big batch. It's still mitigated: each stage has a pass/fail hypothesis, an event, and a cut-review date.

To reach 10/10:
1. Validate the proto-persona with 5 member interviews before week 1.
2. Run a Design Studio session with the community owners on the home screen and the first-session flow (H2).
3. Actually hold the week-4 cut review and delete the stages that fail. That's the step that turns "build everything" back into Lean UX.
4. Keep a weekly experiment log alongside the delivery backlog (dual track).
