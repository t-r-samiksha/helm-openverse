/**
 * The one ingest pipeline, shared by uploads (/api/pipeline) and live
 * recordings (/api/meetings/record), so both get the same checks:
 *
 *   redact -> attack check -> extract -> verify -> save -> embed -> link
 *
 * It is plain sequential code: only extraction and linking need an LLM.
 */
import { createClient } from "@supabase/supabase-js";
import { google } from "@ai-sdk/google";
import { embedMany } from "ai";
import { adaptionChat, hasAdaption } from "@/lib/adaption";
import { EXTRACTION_INSTRUCTIONS, extractionAgent } from "@/lib/mastra/agents/extraction-agent";
import { ExtractionResultSchema, type ExtractedItem } from "@/lib/mastra/schemas/item.schema";
import { scoreExtraction } from "@/lib/mastra/scorers/extraction-scorers";
import { GENERATION_MODEL_NAME } from "@/lib/model";
import { withLLMTrace } from "@/lib/observability";
import { redactPII } from "@/lib/privacy";
import { checkTranscript } from "@/lib/safety";
import { firstReadable } from "@/lib/read-items";
import { withRetry } from "@/lib/retry";
import { askVerifier, capTrust, type Verdict } from "@/lib/verifier";
import { chunkTranscript } from "@/lib/transcript-chunks";
import { searchItems, upsertItemEmbeddings, upsertTranscriptChunks } from "@/lib/vector-store";
import { resolveDeadline } from "@/lib/deadline";
import { applyEvidence, checkEvidence, type Check, type ReviewState } from "@/lib/evidence";
import { judgeRelations, type RelItem } from "@/lib/relations";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);
export const DEFAULT_PROJECT_ID = "a1b2c3d4-0000-0000-0000-000000000001";
const embeddingModel = google.textEmbeddingModel("gemini-embedding-001");

/** Runs fn over items, a few at a time, keeping order. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    })
  );
  return out;
}

// ── 2. Extract ───────────────────────────────────────────────────────────────
/**
 * Found more of the tasks people wrote down in real meetings than the Groq model, and
 * takes meetings too long for Groq's free plan. Not the model that checks the notes.
 */
const NOTES_MODEL = process.env.NOTES_MODEL || "qwen4-35b-a3b";

async function extract(transcript: string): Promise<ExtractedItem[]> {
  const groq = async () =>
    (
      await withRetry(
        () =>
          withLLMTrace(
            { model: GENERATION_MODEL_NAME, endpoint: "/api/pipeline", label: "pipeline-extraction" },
            () => extractionAgent.generate([{ role: "user", content: transcript }])
          ),
        { label: "pipeline-extraction" }
      )
    ).text;
  const adaption = () =>
    adaptionChat(
      NOTES_MODEL,
      [{ role: "system", content: EXTRACTION_INSTRUCTIONS }, { role: "user", content: transcript }],
      { maxTokens: 16_000, timeoutMs: 90_000, delaysMs: [5_000] }
    );
  const { reply, items: found } = await firstReadable([hasAdaption() ? adaption : groq, groq]);

  try {
    console.log("[pipeline] extraction scorers:", JSON.stringify(await scoreExtraction(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1))));
  } catch (e) {
    console.error("[pipeline] scorer run failed:", e);
  }

  // Validate item by item: one malformed item must not lose the others.
  const shape = ExtractionResultSchema.shape.items.element;
  const items: ExtractedItem[] = [];
  for (const candidate of found) {
    // Models write null for "not stated"; the schema expects the key to be absent.
    const clean = Object.fromEntries(Object.entries(candidate ?? {}).filter(([, v]) => v !== null));
    const deadline = clean.deadline as { raw?: unknown } | undefined;
    if (deadline && !deadline.raw) delete clean.deadline;
    const r = shape.safeParse(clean);
    if (r.success) items.push(r.data);
    else console.warn("[pipeline] dropped malformed item:", JSON.stringify(r.error.issues.slice(0, 3)));
  }
  return items.slice(0, 60);
}

// ── 3. Verify ────────────────────────────────────────────────────────────────
type Verified = ExtractedItem & {
  trust_score: number;
  review_state: ReviewState;
  review_reason: string | null;
  checks: Record<string, unknown> & { evidence: Check[] };
};

export async function verify(items: ExtractedItem[], transcript: string): Promise<Verified[]> {
  let opinions: (Verdict | null)[] = items.map(() => null);
  try {
    opinions = await askVerifier(transcript, items.map((i) => ({
      text: i.text, owner: i.owner, deadline: i.deadline?.raw, quote: i.source_quote,
    })));
  } catch (e) {
    console.error("Helm Verifier unavailable; items go to a person:", e);
  }
  return items.map((item, n) => {
    const evidence = checkEvidence({
      text: item.text,
      owner: item.owner,
      deadline_raw: item.deadline?.raw,
      source_quote: item.source_quote,
      transcript,
    });
    const second = opinions[n];
    // Nothing is filed without a second opinion.
    const { trust_score, review_state } = applyEvidence(second ? capTrust(0.9, second) : 0.75, evidence);
    const problem = evidence.find((c) => c.status === "fail") ?? evidence.find((c) => c.status === "warn");
    const reason = second?.why ?? problem?.detail ?? (second ? null : "The second AI could not check this one.");
    return {
      ...item,
      trust_score,
      review_state,
      review_reason: review_state === "auto" ? null : reason,
      checks: { evidence, verifier: second, ...(second ? {} : { unavailable: true }) },
    };
  });
}

// ── 5. Save ──────────────────────────────────────────────────────────────────
type OwnerMatch = { owner_id: string | null; owner_email: string | null; ambiguous: boolean };

export async function ownerResolver(): Promise<(name?: string | null) => OwnerMatch> {
  const { data } = await supabase.from("users").select("id, name, email");
  const users = (data ?? []).map((u) => ({ ...u, key: String(u.name ?? "").trim().toLowerCase() }));
  return (name) => {
    const key = name?.trim().toLowerCase();
    if (!key) return { owner_id: null, owner_email: null, ambiguous: false };
    let hits = users.filter((u) => u.key === key);
    // People are called by first name in meetings.
    if (!hits.length && !key.includes(" ")) hits = users.filter((u) => u.key.split(/\s+/)[0] === key);
    return hits.length === 1
      ? { owner_id: hits[0].id, owner_email: hits[0].email, ambiguous: false }
      : { owner_id: null, owner_email: null, ambiguous: hits.length > 1 };
  };
}

type SavedItem = {
  id: string; text: string; type: string; owner: string | null; review_state: string;
  source_quote: string | null; supersedes_hint: string | null; dependency_hints: string[] | null;
};

// ── 7. Link to each other and to history ─────────────────────────────────────
async function link(saved: SavedItem[], vectors: Map<string, number[]>, meetingId: string, projectId: string) {
  const usable = saved.filter((i) => i.review_state !== "quarantined");
  const ids = new Map<string, true>();
  const needsHistory = usable.filter((i) => i.type === "decision" || i.dependency_hints?.length);
  const hints = needsHistory.flatMap((i) => [...(i.supersedes_hint ? [i.supersedes_hint] : []), ...(i.dependency_hints ?? [])]);
  const hintVectors = hints.length
    ? (await embedMany({ model: embeddingModel, values: hints })).embeddings
    : [];
  const probes = [...needsHistory.flatMap((i) => (vectors.has(i.id) ? [vectors.get(i.id)!] : [])), ...hintVectors];
  const found = await mapLimit(probes, 4, (v) => searchItems(v, { topK: 8, projectId }));
  for (const m of found.flat().sort((x, y) => y.score - x.score)) {
    if (m.meeting_id !== meetingId && m.score >= 0.55 && ids.size < 40) ids.set(m.item_id, true);
  }

  let old: RelItem[] = [];
  if (ids.size) {
    const { data, error } = await supabase
      .from("items")
      .select("id, type, text, owner, source_quote, status, meeting_id, meetings(title, date)")
      .in("id", [...ids.keys()]);
    if (error) throw new Error(error.message);
    old = (data ?? []).map((r) => {
      const m = (Array.isArray(r.meetings) ? r.meetings[0] : r.meetings) as { title?: string; date?: string } | null;
      return { ...r, quote: r.source_quote, meeting_title: m?.title, meeting_date: m?.date };
    });
  }

  const fresh: RelItem[] = usable.map((i) => ({
    ...i, quote: i.source_quote, dependency_hints: i.dependency_hints ?? [],
  }));
  const relations = await judgeRelations(fresh, old);

  const log: string[] = [];
  const textOf = (id: string) => (saved.find((i) => i.id === id) ?? old.find((i) => i.id === id))?.text ?? "";
  for (const d of relations.dependencies) {
    const { data: deps } = await supabase.from("items").select("id, status").in("id", d.depends_on);
    const open = (deps ?? []).some((x) => x.status !== "done");
    const { error } = await supabase
      .from("items")
      .update({ depends_on: d.depends_on, ...(open ? { status: "blocked" } : {}) })
      .eq("id", d.id);
    if (error) throw new Error(error.message);
    log.push(`"${textOf(d.id).slice(0, 60)}" waits on "${textOf(d.depends_on[0]).slice(0, 60)}"`);
  }
  for (const c of relations.conflicts) {
    const { error } = await supabase
      .from("contradictions")
      .insert({ item_a_id: c.old_id, item_b_id: c.new_id, description: c.reason });
    if (error) throw new Error(error.message);
    if (c.kind === "reverses") {
      await supabase.from("items").update({ supersedes_id: c.old_id }).eq("id", c.new_id);
    }
  }
  return { dependencies_resolved: relations.dependencies.length, contradictions_found: relations.conflicts.length, log };
}

// ── The pipeline ─────────────────────────────────────────────────────────────
export class InjectionError extends Error {
  confidence: number;
  constructor(confidence: number) {
    super("This transcript contains instructions aimed at the AI, so Helm stopped before reading it.");
    this.confidence = confidence;
  }
}

export type IngestResult = {
  meeting_id: string;
  items_count: number;
  items_auto: number;
  items_review: number;
  items_quarantined: number;
  pii_found: number;
  chunks_stored: number;
  dependencies_resolved: number;
  contradictions_found: number;
  steps: string[];
  warnings: string[];
};

export async function ingestTranscript(input: {
  transcript: string;
  title: string;
  projectId?: string;
  /** The day the meeting happened; "Friday" is resolved against it. */
  meetingDate?: string;
  /** Set when the meeting row was already saved (live recordings). */
  meetingId?: string;
}): Promise<IngestResult> {
  const { title } = input;
  const projectId = input.projectId || DEFAULT_PROJECT_ID;
  const meetingDate = input.meetingDate || new Date().toISOString();

  // Personal details go first: no AI and no table ever sees them.
  const { redacted: transcript, count: pii_found } = redactPII(input.transcript);
  const attack = await checkTranscript(transcript);
  if (!attack.safe) throw new InjectionError(attack.confidence);

  const extracted = await extract(transcript);
  const clean = await verify(extracted, transcript);

  let meetingId = input.meetingId;
  if (!meetingId) {
    const { data, error } = await supabase
      .from("meetings")
      .insert({ title, date: meetingDate, source_type: "upload", transcript_text: transcript, project_id: projectId })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    meetingId = data.id as string;
  } else if (pii_found) {
    const { error } = await supabase.from("meetings").update({ transcript_text: transcript }).eq("id", meetingId);
    if (error) throw new Error(error.message);
  }

  let saved: SavedItem[] = [];
  if (clean.length) {
    const resolveOwner = await ownerResolver();
    const rows = clean.map((item) => {
      const { ambiguous, ...owner } = resolveOwner(item.owner);
      return {
        meeting_id: meetingId,
        project_id: projectId,
        type: item.type,
        text: item.text,
        owner: item.owner ?? null,
        ...owner,
        deadline_raw: item.deadline?.raw ?? null,
        deadline_iso: resolveDeadline(item.deadline?.raw, meetingDate),
        status: "open",
        trust_score: item.trust_score,
        review_state: ambiguous && item.review_state === "auto" ? "pending_review" : item.review_state,
        review_reason: ambiguous
          ? `Multiple users named '${item.owner}' — manual assignment needed`
          : item.review_reason,
        source_quote: item.source_quote,
        source_timestamp: item.source_timestamp ?? null,
        dependency_hints: item.dependency_hints ?? [],
        supersedes_hint: item.supersedes_hint ?? null,
        enkrypt_checks: item.checks,
      };
    });
    const { data, error } = await supabase
      .from("items")
      .insert(rows)
      .select("id, text, type, owner, review_state, source_quote, supersedes_hint, dependency_hints");
    if (error) throw new Error(error.message);
    saved = data as SavedItem[];
  }

  // Everything below is best effort: the meeting and its items are safe.
  const warnings: string[] = [];
  const attempt = async <T,>(label: string, fallback: T, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      console.error(`[pipeline] ${label} failed:`, e);
      warnings.push(`${label} skipped: ${e instanceof Error ? e.message.slice(0, 200) : "failed"}`);
      return fallback;
    }
  };

  // Quarantined items are never embedded, so they cannot surface in search.
  const vectors = await attempt("Search indexing", new Map<string, number[]>(), async () => {
    const usable = saved.filter((i) => i.review_state !== "quarantined");
    if (!usable.length) return new Map();
    const { embeddings } = await withLLMTrace(
      { model: "gemini-embedding-001", endpoint: "/api/pipeline", label: "pipeline-embedding" },
      () =>
        embedMany({
          model: embeddingModel,
          values: usable.map((i) => `[${i.type}] ${i.text}${i.owner ? ` (owner: ${i.owner})` : ""}`),
        })
    );
    await upsertItemEmbeddings(usable.map((i, k) => ({ item_id: i.id, embedding: embeddings[k] })));
    return new Map(usable.map((i, k) => [i.id, embeddings[k]]));
  });

  const chunks_stored = await attempt("Transcript indexing", 0, async () => {
    const chunks = chunkTranscript(transcript);
    if (!chunks.length) return 0;
    const { embeddings } = await withLLMTrace(
      { model: "gemini-embedding-001", endpoint: "/api/pipeline", label: "pipeline-chunk-embedding" },
      () => embedMany({ model: embeddingModel, values: chunks.map((c) => c.text) })
    );
    await upsertTranscriptChunks(
      chunks.map((c, i) => ({
        meeting_id: meetingId!, project_id: projectId, chunk_index: i, chunk_text: c.text,
        start_time: c.startTime, end_time: c.endTime, embedding: embeddings[i],
      }))
    );
    return chunks.length;
  });

  const links = await attempt(
    "Dependency and contradiction check",
    { dependencies_resolved: 0, contradictions_found: 0, log: [] as string[] },
    () => link(saved, vectors, meetingId!, projectId)
  );

  const count = (s: ReviewState) => saved.filter((i) => i.review_state === s).length;
  const [items_auto, items_review, items_quarantined] = [count("auto"), count("pending_review"), count("quarantined")];
  return {
    meeting_id: meetingId,
    items_count: saved.length,
    items_auto,
    items_review,
    items_quarantined,
    pii_found,
    chunks_stored,
    dependencies_resolved: links.dependencies_resolved,
    contradictions_found: links.contradictions_found,
    steps: [
      `Found ${saved.length} decisions and tasks`,
      `Checked each against the transcript: ${items_auto} verified, ${items_review} need review, ${items_quarantined} held back`,
      `Privacy: ${pii_found} personal detail(s) hidden`,
      `Dependencies: ${links.dependencies_resolved} linked`,
      ...links.log,
      `Contradictions with earlier decisions: ${links.contradictions_found}`,
      ...warnings.map((w) => `⚠ ${w}`),
    ],
    warnings,
  };
}
