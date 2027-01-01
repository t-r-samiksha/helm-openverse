<div align="center">

# Helm

### Where meetings turn into finished work.

**Helm reads a meeting, writes down who promised what, proves it with the exact words,**
**and follows up until it is done.**

### [Open the live site](https://helm-openverse.vercel.app) · [Read the docs](https://helm-openverse.vercel.app/docs)

Create a free workspace for your team, or look around the sample one with a single click. No card, no install.

<a href="https://drive.google.com/file/d/1-WfVsRTDZw39P5weicCxKU7KdwmRAGYv/view?usp=sharing"><img src="docs/demo-cover.jpg" alt="Watch the Helm demo, under 3 minutes" width="100%"></a>

[![Mastra](https://img.shields.io/badge/Mastra-Agents%20%C2%B7%20Workflows%20%C2%B7%20Evals-000000?style=for-the-badge)](https://mastra.ai)
[![pgvector](https://img.shields.io/badge/Supabase%20pgvector-Vector%20Memory-3ECF8E?style=for-the-badge)](https://supabase.com/docs/guides/database/extensions/pgvector)
[![Adaption Labs](https://img.shields.io/badge/Adaption%20Labs-Helm%20Verifier-6E56CF?style=for-the-badge)](https://adaptionlabs.ai)

![Next.js](https://img.shields.io/badge/Next.js%2016-black?style=flat-square&logo=next.js)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini%20Embeddings-4285F4?style=flat-square&logo=google&logoColor=white)
![Groq](https://img.shields.io/badge/Groq%20gpt--oss%20%2B%20Whisper-F55036?style=flat-square)

</div>

---

## The Problem

Teams, Zoom AI Companion, and Otter are note-takers. They give you a transcript and a summary — *what was said* — and then stop. What they never do:

- **Turn talk into tracked work.** A summary isn't a task. It has no owner you can query, no deadline you can monitor, and nobody chases it.
- **Track execution.** The moment the call ends, the tool forgets. An action item goes overdue and nobody knows until a human notices.
- **Validate their own output.** LLM summarizers hallucinate owners, invent deadlines, and confidently write "$50k budget approved" with zero provenance. There is no trust signal.
- **Reason across meetings.** A decision today that reverses one from last month sails through silently — no contradiction detection, no memory.

The value isn't in the summary. It's in everything **after** it: follow-through, trust, cross-meeting intelligence, and autonomy you can actually let loose because a human stays in the loop.

---

## Our Solution

Helm is an **AI Chief of Staff** that turns meetings into tracked, trustworthy, executed work:

```
Record  ->  Transcribe  ->  Extract  ->  Validate  ->  Remember  ->  Monitor  ->  Follow-up  ->  Strategic Intelligence
(Jitsi)    (Groq Whisper)  (Mastra)    (Verifier+rules)(pgvector)   (workflow)  (HITL approval)   (5 insight engines)
```

Helm doesn't just take notes — **it chases outcomes.** Every extracted item carries a *visible trust score* earned from a second AI, Helm Verifier, and fixed evidence rules. Overdue commitments are flipped to at-risk by a rule-based state machine. Follow-up nudges are drafted by an agent, policy-screened, and **suspended for human approval** before a single email goes out. And because every decision is embedded in vector memory (Supabase pgvector), Helm catches contradictions across meetings and answers *"why did we switch databases?"* with citations.

---

## Workspaces and connected tools

- **One workspace per team.** Whoever signs up starts a workspace and invites the rest with a link. Nobody can see another team's meetings: every server call is limited to the caller's workspace in [`lib/db.ts`](helm-web/lib/db.ts), and the database enforces the same rule for the browser in [`supabase/workspaces.sql`](helm-web/supabase/workspaces.sql).
- **A sample workspace** with a college fest team opens in one click, as the team lead or as a member. It is rebuilt every few hours. Visitors can try everything except settings and connected tools.
- **Five tools (beta).** Send a checked task to **Jira, Asana or Linear**, with the quote behind it. Send reminders and the weekly report to **Slack or Microsoft Teams**. Access keys are encrypted before they are stored.

---

## How Helm proves every item

Open any task and Helm answers **"Why trust this?"** with the exact quote and the result of each check:

| Check | Question it answers | Done by |
|---|---|---|
| Quote | Were these words really said? | Helm rule |
| Owner | Was this person speaking, or named, right there? | Helm rule |
| Deadline | Was this deadline really said? | Helm rule |
| Amount | Does the money match, including "50k", "2 lakh" and "pachaas hazaar"? | Helm rule |
| Second opinion | Was this really agreed, by this person, with this deadline and amount? | Helm Verifier |

Rules can only lower trust, never raise it. Doubtful items go to a person, and an amount nobody said is kept out of search.

- **Real dates:** "by Friday", "kal tak" and "naalaikku" become calendar dates, so at-risk alerts work.
- **Contradictions:** an AI reads both decisions and explains what changed. Similar wording alone is not a conflict.
- **Roles:** only a team lead can approve a follow-up, checked on the server. See [`helm-web/lib/auth.ts`](helm-web/lib/auth.ts) and [`helm-web/supabase/security.sql`](helm-web/supabase/security.sql).
- **Daily check:** an [n8n workflow](n8n/README.md) checks deadlines each morning. It can draft follow-ups but never send them.

Test the rules with `npm test` in `helm-web`.

---

## Architecture

```mermaid
flowchart TB
    subgraph REC[Recording Layer]
        J[Jitsi live room - auto-record]
        U[Upload - transcript / audio]
        W[Groq Whisper - whisper-large-v3]
    end

    subgraph ENK[Four checks]
        C1[Hide personal details, stop attacks - HARD GATE]
        C2[Helm Verifier - second AI reads the whole meeting]
        C3[Evidence rules - quote, owner, deadline, amount]
        C4[Nudge check - HARD GATE]
    end

    subgraph MAS[Mastra Agents & Workflows]
        EX[extractionAgent<br/>one shared prompt]
        ASK[Ask - RAG over 3 tables]
        BRF[Project brief]
        FUP[followupHitlWorkflow<br/>suspend / resume]
        SCOR[4 eval scorers]
    end

    subgraph MEM[Vector Memory - Supabase pgvector, halfvec 3072-d, HNSW cosine]
        Q1[(item_embeddings)]
        Q2[(transcript_chunks)]
        Q3[(document_chunks)]
    end

    subgraph OUT[Dashboard & Follow-up]
        D[Role-based dashboard]
        RQ[Review / quarantine queue]
        AQ[Approval queue - HITL]
        SI[5 strategic engines]
    end

    J --> W --> C1
    U --> C1
    C1 -->|safe| EX --> C2 --> C3
    C3 --> PG[(Supabase Postgres)]
    C3 -->|non-quarantined| Q1
    EX -.evaluated by.-> SCOR
    PG --> FUP --> C4 --> AQ
    Q1 & Q2 & Q3 --> ASK
    Q1 & Q2 --> BRF
    Q1 --> SI
    PG --> D
    PG --> RQ
```

**Trust routing:** `> 0.85 -> auto` (dashboard) · `0.60–0.85 -> review` · `< 0.60 -> quarantine` (never embedded, so never searchable).

**How the upload pipeline runs (`POST /api/pipeline`):** hide personal details → attack check → extraction → Helm Verifier + evidence rules → save to Supabase → embed items + transcript chunks → dependency linking → contradiction / supersede detection. The steps run as **fixed sequential code**: an LLM-orchestrated supervisor that picked the next tool itself proved unreliable on open-weight models (it once reported success while writing nothing), so only extraction uses the LLM. Every vector step is best-effort: a failure returns a warning, never a lost upload.

---

## Key Features

| Feature | What it does |
|---|---|
| **Live meeting rooms** | Jitsi rooms (`/rooms/[id]`) where the host's browser auto-records the mic hands-free; one tap adds the meeting tab's audio to the *same* recording. Jitsi's live speaker timeline labels each transcript line by who spoke most of it (lag-corrected), and silence segments Whisper invents text for are dropped |
| **AI extraction** | One shared extraction prompt (uploads, recordings, evals) → decisions, action items, deadlines, dependencies, and assignees as structured Zod-validated JSON — resolving first-person pronouns to speaker names, attaching dependencies to the item that is *waiting*, and flagging reversals with a `supersedes_hint` |
| **Trust score on every item** | A second AI plus evidence rules → a visible 0–1 trust score; items nobody agreed to are quarantined |
| **One-click corrections** | When the second AI finds a wrong owner, deadline or amount, the lead sees the fix and applies it with one tap |
| **Try to fool Helm** | Change a true item in a sample meeting and watch Helm catch it live (`/challenge`) |
| **Scorecard** | How many planted mistakes each checker catches, with the limits of the test stated (`/scorecard`) |
| **Next meeting opener** | What was promised last time, what is late, stuck or done, ready to paste into WhatsApp (`/meetings/next`) |
| **Nudges in the team's language** | Follow-ups drafted in English, Hinglish or Tanglish, matching how the person talks |
| **Cross-meeting memory + contradictions** | Vector search shortlists earlier decisions, then an AI reads each pair and explains any real conflict |
| **Lifecycle state machine** | `Open → In Progress → At Risk → Blocked → Done` driven by deadline / silence / dependency rules |
| **HITL follow-up approval queue** | The follow-up workflow `suspend()`s with a drafted nudge; a manager approves/rejects to `resume()` it — nothing sends without a human tap |
| **Tiered escalation** | Tier 1 friendly nudge → assignee · Tier 2 firmer + CC the owner's manager · Tier 3 urgent flag |
| **Role-based views** | Employees get a personal task workspace; managers/VPs get team analytics, review & approval queues |
| **Real-time team chat** | Channels + DMs over Supabase Realtime (`postgres_changes` on `messages`) |
| **Calendar** | `react-big-calendar` overlaying scheduled rooms and item deadlines |
| **AI knowledge base** | Ask questions across all meeting history → cited answers `[Meeting Title]`, superseded decisions flagged |
| **Weekly reports** | What was finished, what is left and what was decided, also sent to Slack or Teams |
| **Connected tools (beta)** | Checked tasks go to Jira, Asana or Linear; reminders and reports go to Slack or Microsoft Teams |
| **Workspaces and invites** | Every team gets its own private workspace and an invite link |
| **Email notifications** | Approved follow-ups and deadline reminders delivered via Resend |

---

## Mandatory Stack Integration

> Helm ships **two Mastra surfaces**: the standalone Mastra backend (`helm`, deployed on Railway) is the full agent project — **5 agents, 5 tools, 5 workflows, 4 scorers, composite storage + observability**; the deployed Next.js app (`helm-web`, Vercel) **embeds a load-bearing subset** (6 workflows, 2 agents, 4 scorers, LibSQL store) executed directly by API routes. The website runs on `helm-web` alone; it does not call the Railway backend.

### Mastra Integration — Agents · Workflows · Tools · Evals

**Registration (`Helm/src/mastra/index.ts`):** `new Mastra({ workflows, agents, tools, scorers, storage, observability, logger })` with a `MastraCompositeStore` (LibSQL default + DuckDB observability domain), `Observability` (`MastraStorageExporter` + `MastraPlatformExporter` + `SensitiveDataFilter`), and a `PinoLogger`.

#### Agents (5, earlier standalone backend in `Helm/`)

The web app does not call this backend. It keeps its original design, including Qdrant and Enkrypt AI.

| Agent | Model | Role |
|---|---|---|
| **`supervisorAgent`** | `gemini-2.5-flash` | The **supervisor-orchestrating-specialists** pattern. Given `{ title, transcript }`, it calls **9 registered tools in a strict order** via function-calling: `runInjectionCheck → runExtraction → scoreTrustItems → redactPii → persistPipeline → detectContradictions` (+ `resolveDependencies`, `enkryptCheck`, `qdrantWrite`). Returns a structured pipeline summary. |
| **`extractionAgent`** | `gemini-2.5-flash` | Transcript → `{ items: [...] }` structured JSON; mandatory verbatim `source_quote`, omits unknown fields (no hallucinated owners). |
| **`followupAgent`** | `gemini-2.5-flash` | Drafts a tiered, 2–3 sentence follow-up nudge addressed to the owner by name. Step 1 of the HITL workflow. |
| **`askAgent`** | `gemini-2.5-flash` | RAG knowledge assistant — calls `qdrantSearch` across `meeting_items` + `transcript_chunks` + `documents`, answers **only** from results, cites `[Meeting Title]`, and **skips quarantined items**. |
| **`briefAgent`** | `gemini-2.5-flash` | Synthesizes a structured project brief (Goal / Progress / Completed / Pending / Responsibilities / Key Decisions) from the top-20 Qdrant results, with inline citations. |

> **Model note:** backend agents run on **Gemini 2.5 Flash** (`google/gemini-2.5-flash`). The *web app* writes meeting notes with **Qwen (`qwen4-35b-a3b`) on Adaption Labs**, which found more of the tasks people wrote down for real meetings and reads long ones; free Groq is the backup. Other text comes from **Groq `openai/gpt-oss-120b`** (set by `GROQ_MODEL`), using the same `GROQ_API_KEY` as Whisper transcription. It moved first from Gemini (free-tier quota walls) to Featherless `Qwen3-32B`, then to Groq when that subscription lapsed; `gpt-oss-120b` was chosen because it copies source quotes verbatim, which the evidence rules depend on. Each swap was one line in `lib/model.ts` thanks to Mastra's provider-agnostic `Agent.model`. Gemini is retained for **embeddings + audio diarization**.

#### Workflows (real `createWorkflow` / `createStep` graphs)

| Workflow | Steps | HITL |
|---|---|---|
| **`followupHitlWorkflow`** | `draft-nudge` → `policy-check` (`lib/safety.ts`) → **`human-approval` (`suspend()` → `resume()`)** | Yes |
| **`riskMonitorWorkflow`** | `fetch-items` → `evaluate-and-apply` (dependency / deadline / silence rules → status transitions) | No |
| **`reminderWorkflow`** | `find-due-items` → `create-reminders` (24h dedup, email owners, chat tools) | No |
| **`weeklyReportWorkflow`** | `aggregate-week` (ROI scores) → `notify-team` | No |
| **`strategicInsightWorkflow`** | `seed` → 5 engine steps → `sort-signals` | No |
| **`pipelineSupervisorWorkflow`** *(helm-web)* | `extract → validate-schema → trust-score → pii-check → eval-score` | No |

**HITL, in detail:** `followupHitlWorkflow` drafts a nudge, runs the nudge check, then `suspend({ draft, owner, policy_passed })` and stops. `POST /api/followup/draft` persists the draft and keeps the live `Run` in memory keyed by `escalation_id`; when a manager approves at `/followups`, `POST /api/followup/resolve` calls `run.resume({ step: "human-approval", resumeData: { approved } })` on that exact run when it is still in memory (same server instance). On serverless hosting the draft and approve requests usually land on different instances, so the decision is recorded in `escalation_logs` and the email is sent from there — **either way, nothing is sent without a human tap.**

#### Tools (5 registered `createTool`, standalone backend)

These belong to the standalone backend and still target Qdrant; the web app does its vector work through `helm-web/lib/vector-store.ts` (see below).

| Tool | Purpose |
|---|---|
| **`dependencyResolverTool`** | Embeds each `dependency_hint`, hybrid-searches Qdrant filtered by `project_id`, links matches > 0.7 into `depends_on` (never auto-links weak matches) |
| **`qdrantSearchTool`** | Multi-collection semantic search with payload filters + quarantine exclusion (used by `askAgent` / `briefAgent`) |
| **`qdrantWriteTool`** | Embeds + upserts items to Qdrant with a full metadata payload |
| **`enkryptCheckTool`** | Wraps Enkrypt guardrail calls (adherence / relevancy / injection / policy) |
| **`piiRedactorTool`** | Detects (Enkrypt) + regex-redacts PII before storage |

*(The supervisor also composes inline tools: `runInjectionCheck`, `runExtraction`, `scoreTrustItems`, `persistPipeline`, `detectContradictions`. Transcription is handled by a Groq route, not a Mastra tool.)*

#### Evals / Scorers (4 deterministic `createScorer`)

`itemCountScorer` · `ownerAccuracyScorer` · `typeAccuracyScorer` · `sourceQuotePresenceScorer` — each a `.preprocess → .generateScore → .generateReason` pipeline that emits an explainable reason (*"2/3 owners correct. Missing: Priya on…"*). They run **live in the ingestion pipeline** on every extraction and on demand via `POST /api/evals/run` against a golden transcript.

#### Observability

Backend: Mastra `Observability` with storage + platform exporters and a `SensitiveDataFilter`, persisted to DuckDB. Web app: an OpenTelemetry-style `withLLMTrace` wrapper records model, latency, tokens, prompt **hash** (never raw prompts), and status for every LLM call — surfaced at `/observability`.

---

### Vector Memory — Supabase pgvector

Vector memory is the substrate for search, cited Q&A, dependency linking, contradiction detection, and two strategic engines. It lives in the **same Supabase Postgres** as the rest of the data, via the `pgvector` extension: no extra service, account, or env vars.

**Setup:** run [`helm-web/supabase/pgvector.sql`](helm-web/supabase/pgvector.sql) once in the Supabase SQL Editor. Code: [`helm-web/lib/vector-store.ts`](helm-web/lib/vector-store.ts).

**Tables (3 · `halfvec(3072)` · HNSW cosine index · `gemini-embedding-001`):**

| Table | Columns | Purpose |
|---|---|---|
| **`item_embeddings`** | `item_id` (→ `items`, cascade delete), `embedding` | Dependency resolution, contradiction detection, cross-project matching, Ask, project brief |
| **`transcript_chunks`** | `meeting_id` (→ `meetings`, cascade), `chunk_index, chunk_text, start_time, end_time, project_id, embedding` | Fine-grained "time-travel" search + source citations (uploads *and* live recordings) |
| **`document_chunks`** | `document_id` (→ `documents`, cascade), `chunk_index, chunk_text, project_id, embedding` | RAG over uploaded project docs |

`halfvec` keeps the existing 3072-d Gemini embeddings unchanged (the standard `vector` index caps at 2000 dimensions; `halfvec` HNSW supports up to 4000) at half the storage.

**Search functions** (`match_items`, `match_transcript_chunks`, `match_document_chunks`) return a 0–1 cosine similarity, called from server code with `supabase.rpc`.

**How it's used:**

- **Filtered search:** vector similarity plus SQL filters on `project_id`. `match_items` joins `items`/`meetings` at query time, so **review state, owner and meeting title are always live**: an item a reviewer later quarantines drops out of search immediately (a copied vector payload would have gone stale).
- **Cross-meeting contradiction detection:** each new decision is embedded and searched; a **> 0.85**-similar decision from a *different* meeting is written to `contradictions`. A decision with a `supersedes_hint` (e.g. "use MongoDB") is linked to the earlier decision it replaces when that decision scores **≥ 0.65** (short hint phrases score lower against full sentences than sentence-vs-sentence).
- **Dependency resolution:** `dependency_hints` (always on the item that is *waiting*) are embedded and searched within the project; matches **> 0.7** populate `depends_on`, which the risk monitor uses for the "blocked" rule.
- **RAG for Ask:** one query embedding fans out across all 3 tables; the assistant answers only from results with `[Meeting Title]` citations and refuses to fabricate.
- **Cross-project:** the `cross-project` insight engine finds **> 0.88** parallels in other projects' decisions; the `recurring-blocker` engine clusters dependency-hint embeddings at **> 0.8** cosine.
- **Quarantine invariant:** quarantined items are saved to Postgres for human triage but **never embedded**, so a hallucination can't surface in search or citations.
- **Locked down:** row-level security is on with no policies and the search functions are revoked from `anon`/`authenticated`, so only server routes (service-role key) can read or write vectors.
- **Resilient:** vector reads and writes retry transient network errors and rate limits (`lib/retry.ts`).

---

### Helm Verifier and the safety checks

The AI that writes the notes never gets the last word. Four checks run around it:

| # | Check | How | If it fails |
|---|---|---|---|
| **1** | **Personal details** | Patterns on our own server: phone, email, PAN, Aadhaar, card, UPI, bank account, IFSC | Hidden before any AI or table sees the text |
| **2** | **Attack on the AI** | A model reads the transcript against a written policy | **Hard stop**, nothing is processed |
| **3** | **Is it true?** | Helm Verifier reads the whole meeting and judges every item, then evidence rules check the quote, owner, deadline and amount | Wrong detail → the lead, with a suggested fix. Never agreed or made up → quarantined |
| **4** | **Is the nudge fit to send?** | Same policy model, looking for insults, threats and private details | **Hard stop**, the draft is blocked |

- **A different model checks the work.** Qwen writes the notes and DeepSeek checks them, both on Adaption Labs. If that is down, `gpt-oss-120b` writes and another Qwen model checks, both free on Groq. On Groq, very long meetings cannot be processed.
- **Trust only goes down.** Rules and verifier can lower a score, never raise it.
- **No answer is never a pass.** If a check can't run, the item goes to a person.
- **Two main AI calls per meeting**, one to write and one to check, under 0.03 Adaption credits together.
- **Tested on real meetings too.** On 8 recorded meetings from the AMI Meeting Corpus (CC BY 4.0), every name Helm put on a matched task was right (13 of 13). Every mark is in [`tests/real-meetings.json`](helm-web/tests/real-meetings.json).

**Why not Enkrypt AI?** Helm used it first. Our plan allowed 10 calls a minute while a 15-item meeting needed about 45, and it judged one quoted line at a time, so it could miss ideas the team later rejected. The scorecard keeps the comparison.

Code: [`lib/verifier.ts`](helm-web/lib/verifier.ts), [`lib/safety.ts`](helm-web/lib/safety.ts), [`lib/privacy.ts`](helm-web/lib/privacy.ts), [`lib/evidence.ts`](helm-web/lib/evidence.ts). Tests: [`tests/verifier.eval.ts`](helm-web/tests/verifier.eval.ts), [`tests/safety.eval.ts`](helm-web/tests/safety.eval.ts).

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · lucide-react · react-big-calendar · @dnd-kit · @jitsi/react-sdk |
| **Agent Runtime** | Mastra (`@mastra/core`, `@mastra/libsql`; backend also `@mastra/qdrant`, `@mastra/duckdb`, `@mastra/observability`) · Node.js |
| **AI** | **Qwen on Adaption Labs** (meeting notes) · **Groq `openai/gpt-oss-120b`** (other text, backup notes) · Google **Gemini 2.5 Flash** (backend agents) · **Gemini `gemini-embedding-001`** 3072-d embeddings · **Groq `whisper-large-v3`** transcription |
| **Database** | Supabase — Postgres + Realtime + Auth |
| **Vector DB** | Supabase **pgvector** (3 tables, `halfvec(3072)`, HNSW cosine) — formerly Qdrant Cloud |
| **Checking** | Helm Verifier on Adaption Labs (Groq backup) · evidence rules · pattern-based privacy |
| **Email / Notify** | Resend · Slack and Microsoft Teams webhooks |
| **Deployment** | Vercel (web) + Railway (Mastra backend) |

*Runs on free tiers, open source and Adaption Labs credits.*

---

## Project Structure

```
Helm/
├── helm-web/                        # Next.js 16 full-stack app  (Vercel)
│   ├── app/
│   │   ├── (auth)/                  # login / signup (Supabase Auth)
│   │   ├── api/                     # 66 route handlers (pipeline, search, followup, chat, rooms...)
│   │   ├── page.tsx  items/ decisions/ meetings/ review/ followups/
│   │   ├── search/ chat/ calendar/ team/ reports/ rooms/ observability/ settings/ docs/
│   │   └── components/              # UI (Sidebar, Kanban, Trust badges, chat, calendar...)
│   ├── lib/
│   │   ├── mastra/                  # EMBEDDED Mastra runtime
│   │   │   ├── index.ts             #   Mastra({ 6 workflows, 2 agents, 4 scorers, LibSQL })
│   │   │   ├── agents/              #   extraction-agent, followup-agent
│   │   │   ├── workflows/           #   followup-hitl, risk-monitor, reminder,
│   │   │   │                        #   weekly-report, strategic-insight, pipeline-supervisor
│   │   │   ├── scorers/             #   4 deterministic eval scorers
│   │   │   └── schemas/             #   shared Zod item schema
│   │   ├── vector-store.ts          # pgvector writes + searches (match_* RPCs)
│   │   ├── transcript-chunks.ts     # shared ~45s transcript chunker
│   │   ├── retry.ts                 # retry for 429 / 5xx / network drops
│   │   ├── model.ts  security.ts  observability.ts  mailer.ts  diarize.ts
│   ├── supabase/                    # one-time database setup (see Getting Started)
│   └── package.json
│
└── Helm/  (helm-mastra)             # Standalone Mastra backend  (Railway; not used by the website)
    └── src/mastra/
        ├── index.ts                 # Mastra({ 5 agents, 5 tools, 5 workflows, 4 scorers,
        │                            #          CompositeStore + Observability + Pino })
        ├── agents/                  # supervisor · extraction · followup · ask · brief
        ├── tools/                   # dependency-resolver · qdrant-search · qdrant-write
        │                            # · enkrypt-check · pii-redactor
        ├── workflows/               # risk-monitor · followup-hitl · reminder
        │                            # · weekly-report · strategic-insight
        ├── scorers/                 # extraction-scorer (4)
        └── schemas/                 # item.schema.ts
```

---

## Screenshots / Demo

> **Demo video:** [Watch on Google Drive (under 3 min)](https://drive.google.com/file/d/1-WfVsRTDZw39P5weicCxKU7KdwmRAGYv/view?usp=sharing)   ·   **Live:** [helm-openverse.vercel.app](https://helm-openverse.vercel.app)

<table>
<tr>
<td width="50%"><img src="helm-web/public/screens/dashboard.jpg" alt="Home screen"><br><b>Home</b><br>What's late, stuck and done across the team</td>
<td width="50%"><img src="helm-web/public/screens/trust.jpg" alt="Why trust this? screen"><br><b>Why trust this?</b><br>The exact words behind a task, and every check it passed</td>
</tr>
<tr>
<td width="50%"><img src="helm-web/public/screens/fool.jpg" alt="Try to fool Helm screen"><br><b>Try to fool Helm</b><br>Blame the wrong person, and Helm says who really took the job</td>
<td width="50%"><img src="helm-web/public/screens/decisions.jpg" alt="Decisions screen"><br><b>Decisions</b><br>Changed decisions side by side, with the reason</td>
</tr>
<tr>
<td width="50%"><img src="helm-web/public/screens/ask.jpg" alt="Ask screen"><br><b>Ask</b><br>An answer that names the meeting it came from</td>
<td width="50%"><img src="helm-web/public/screens/approvals.jpg" alt="Follow-ups screen"><br><b>Follow-ups</b><br>Follow-ups wait here until a person presses send</td>
</tr>
<tr>
<td width="50%"><img src="helm-web/public/screens/chat.jpg" alt="Team chat screen"><br><b>Team chat</b><br>Live chat next to the work</td>
<td width="50%"><img src="helm-web/public/screens/report.jpg" alt="Weekly report screen"><br><b>Weekly report</b><br>Done, pending, and what was decided</td>
</tr>
</table>

---

## Getting Started

```bash
# 1 - Frontend (Next.js full-stack app, includes embedded Mastra)
cd helm-web
npm install
cp .env.example .env.local      # fill in the values (see below)
npm run dev                     # -> http://localhost:3000

# 2 - (optional) Standalone Mastra backend + playground
cd ../Helm
npm install
cp .env.example .env            # backend uses SUPABASE_URL (no NEXT_PUBLIC_ prefix)
npm run dev                     # -> Mastra dev playground

# 3 - One-time DB setup, in the Supabase SQL Editor, from helm-web/supabase, in this order:
#     schema.sql  ->  pgvector.sql  ->  integrations.sql  ->  security.sql  ->  workspaces.sql
```

---

## Environment Variables

**`helm-web/.env.local`** (frontend + embedded Mastra):

```bash
NEXT_PUBLIC_SUPABASE_URL=          # Supabase project URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=     # anon key (client)
SUPABASE_SERVICE_ROLE_KEY=         # service-role key (server routes)
NEXT_PUBLIC_SITE_URL=              # canonical origin for auth email links (prod)
GOOGLE_GENERATIVE_AI_API_KEY=      # Gemini embeddings + audio diarization
GROQ_API_KEY=                      # Whisper transcription + text generation
GROQ_MODEL=                        # optional, default openai/gpt-oss-120b
ADAPTION_API_KEY=                  # Meeting notes and Helm Verifier (optional -> free Groq backup)
RESEND_API_KEY=                    # email delivery (optional -> console fallback)
RESEND_FROM=                       # verified sender (optional)
CRON_SECRET=                       # Vercel's daily reminders and Monday report, 24+ characters (optional)
HELM_CRON_SECRET=                  # lets n8n run the deadline check, 24+ characters (optional)
NEXT_PUBLIC_JITSI_DOMAIN=          # meeting host (default meet.jit.si)
```

Slack, Microsoft Teams, Jira, Asana and Linear are connected by each team lead in Settings, not here. Vector memory needs no variables of its own: it uses the Supabase URL and service-role key.

**`Helm/.env`** (standalone Mastra backend) uses **non-prefixed** `SUPABASE_URL` / `SUPABASE_ANON_KEY` plus `GOOGLE_GENERATIVE_AI_API_KEY`, `QDRANT_*`, `ENKRYPT_API_KEY`, `GROQ_API_KEY`, `SLACK_WEBHOOK_URL`.

---

## Live Deployment

| Surface | URL |
|---|---|
| **Frontend (Next.js + embedded Mastra)** | [helm-openverse.vercel.app](https://helm-openverse.vercel.app) |
| **Database** | Supabase Cloud (Postgres + Realtime + Auth) |
| **Vector DB** | Supabase pgvector (same project) |

---

<div align="center">

**Helm. Where meetings turn into finished work.**
Built on Mastra · Supabase pgvector · Adaption Labs

</div>
