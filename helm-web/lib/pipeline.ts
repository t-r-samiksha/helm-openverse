/**
 * The one ingest pipeline, shared by uploads (/api/pipeline) and live
 * recordings (/api/meetings/record), so both get the same checks:
 *
 *   attack check -> extract -> verify -> redact -> save -> embed -> link
 *
 * It is plain sequential code: only extraction and linking need an LLM.
 */
import { createClient } from "@supabase/supabase-js";
import { google } from "@ai-sdk/google";
import { embedMany } from "ai";
import { extractionAgent } from "@/lib/mastra/agents/extraction-agent";
import { ExtractionResultSchema, type ExtractedItem } from "@/lib/mastra/schemas/item.schema";
import { scoreExtraction } from "@/lib/mastra/scorers/extraction-scorers";
import { GENERATION_MODEL_NAME } from "@/lib/model";
import { withLLMTrace } from "@/lib/observability";
import { withRetry } from "@/lib/retry";
import { chunkTranscript } from "@/lib/transcript-chunks";
import { searchItems, upsertItemEmbeddings, upsertTranscriptChunks } from "@/lib/vector-store";
import { resolveDeadline } from "@/lib/deadline";
import { applyEvidence, checkEvidence, quoteWindow, type Check, type ReviewState } from "@/lib/evidence";
import { judgeRelations, type RelItem } from "@/lib/relations";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);
const ENKRYPT_KEY = process.env.ENKRYPT_API_KEY!;
const ENKRYPT_BASE = "https://api.enkryptai.com";
export const DEFAULT_PROJECT_ID = "a1b2c3d4-0000-0000-0000-000000000001";
const embeddingModel = google.textEmbeddingModel("gemini-embedding-001");

async function enkryptPost(path: string, body: unknown) {
  // Enkrypt enforces a per-minute rate limit (429); a meeting with many items
  // makes ~4 calls per item, so retry transient failures instead of failing
  // the whole upload.
  return withRetry(
    async () => {
      const res = await fetch(ENKRYPT_BASE + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: ENKRYPT_KEY },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        // Surface the actual Enkrypt error body, not just the status — a 400 here
        // tells you exactly which field is wrong (e.g. "Missing pii.entities").
        const errBody = await res.text().catch(() => "");
        throw Object.assign(new Error(`Enkrypt ${path} → ${res.status}: ${errBody}`), {
          statusCode: res.status,
        });
      }
      return res.json();
    },
    { label: `enkrypt${path}`, delaysMs: [3_000, 8_000, 20_000] }
  );
}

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

// ── Privacy ──────────────────────────────────────────────────────────────────
const PII_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b[A-Z]{5}\d{4}[A-Z]\b/g, label: "REDACTED_PAN" },
  { pattern: /\b(?:\d{4}[\s\-]?){3}\d{4}\b/g, label: "REDACTED_CARD" },
  { pattern: /\b\d{4}[\s\-]?\d{4}[\s\-]?\d{4}\b/g, label: "REDACTED_AADHAAR" },
  { pattern: /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g, label: "REDACTED_EMAIL" },
  { pattern: /(?:\+91[\s\-]?)?[6-9]\d{9}\b/g, label: "REDACTED_PHONE" },
  { pattern: /\+(?!91\b)\d{1,3}[\s\-]?\(?\d{1,4}\)?[\s\-]?\d{3,5}[\s\-]?\d{4,8}/g, label: "REDACTED_PHONE" },
];

function redactPII(text: string): { redacted: string; count: number } {
  let redacted = text;
  let count = 0;
  for (const { pattern, label } of PII_PATTERNS) {
    pattern.lastIndex = 0;
    const matches = redacted.match(pattern);
    if (matches) {
      count += matches.length;
      redacted = redacted.replace(pattern, `[${label}]`);
    }
  }
  return { redacted, count };
}

// The Enkrypt PII detector (unlike injection_attack) requires an explicit list
// of entity types to look for — omitting it 400s with "Missing pii.entities".
// Names follow Enkrypt's entity catalogue (2026.12); the old Presidio-style
// names (PERSON, CREDIT_CARD, IP_ADDRESS, IBAN_CODE, LOCATION) now 400. A
// person's name (full_name) is deliberately excluded: meeting items name
// their owner by design, so it would flag every item.
const PII_ENTITIES = [
  "email_address",
  "phone_number",
  "payment_card_number",
  "us_ssn",
  "ipv4_address",
  "iban",
  "us_passport",
  "street_address",
];

async function enkryptPiiCheck(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    const r = await enkryptPost("/guardrails/detect", {
      text,
      detectors: { pii: { enabled: true, entities: PII_ENTITIES } },
    });
    return r.summary?.pii === 1;
  } catch (err) {
    console.error("Enkrypt PII check failed, relying on local regex only:", err);
    return false;
  }
}

// ── 1. Attack check ──────────────────────────────────────────────────────────
export async function checkInjection(text: string): Promise<{ safe: boolean; confidence: number }> {
  const r = await enkryptPost("/guardrails/detect", {
    text,
    detectors: { injection_attack: { enabled: true } },
  });
  return {
    safe: r.summary?.injection_attack !== 1,
    confidence: parseFloat(r.details?.injection_attack?.attack) || 0,
  };
}

// ── 2. Extract ───────────────────────────────────────────────────────────────
async function extract(transcript: string): Promise<ExtractedItem[]> {
  const response = await withRetry(
    () =>
      withLLMTrace(
        { model: GENERATION_MODEL_NAME, endpoint: "/api/pipeline", label: "pipeline-extraction" },
        () => extractionAgent.generate([{ role: "user", content: transcript }])
      ),
    { label: "pipeline-extraction" }
  );
  const raw = response.text;
  const [a, b] = [raw.indexOf("{"), raw.lastIndexOf("}")];
  if (a < 0 || b < a) throw new Error("The AI did not return a readable list of items. Please try again.");
  const cleaned = raw.slice(a, b + 1);
  const parsed = JSON.parse(cleaned);

  try {
    console.log("[pipeline] extraction scorers:", JSON.stringify(await scoreExtraction(cleaned)));
  } catch (e) {
    console.error("[pipeline] scorer run failed:", e);
  }

  // Validate item by item: one malformed item must not lose the others.
  const shape = ExtractionResultSchema.shape.items.element;
  const items: ExtractedItem[] = [];
  for (const candidate of Array.isArray(parsed.items) ? parsed.items : []) {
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

async function verify(item: ExtractedItem, transcript: string, title: string): Promise<Verified> {
  const evidence = checkEvidence({
    text: item.text,
    owner: item.owner,
    deadline_raw: item.deadline?.raw,
    source_quote: item.source_quote,
    transcript,
  });

  // The line keeps its "[MM:SS] Name:" label, which is what ties "I" to a name.
  // If the quote isn't in the transcript, judge against the whole meeting:
  // using the quote itself would let an invented quote prove itself.
  const context = quoteWindow(transcript, item.source_quote, 0) ?? transcript.slice(0, 20_000);
  let base = 0.75; // providers down: a person decides
  let scores: Record<string, unknown> = { unavailable: true };
  try {
    const [adherence, relevancy] = await Promise.all([
      enkryptPost("/guardrails/adherence", { context, llm_answer: item.text }),
      enkryptPost("/guardrails/relevancy", {
        question: `What decisions and action items were discussed in "${title}"?`,
        llm_answer: item.text,
      }),
    ]);
    const adherence_score = parseFloat(adherence.summary?.adherence_score) || 0;
    const relevancy_score = parseFloat(relevancy.summary?.relevancy_score) || 0;
    base = adherence_score !== 1 ? 0 : relevancy_score === 1 ? 0.9 : 0.7;
    scores = { adherence_score, relevancy_score };
  } catch (e) {
    console.error("Enkrypt scoring failed; item sent to review:", e);
  }

  const { trust_score, review_state } = applyEvidence(base, evidence);
  const problem = evidence.find((c) => c.status === "fail") ?? evidence.find((c) => c.status === "warn");
  return {
    ...item,
    trust_score,
    review_state,
    review_reason: review_state === "auto" ? null : (problem?.detail ?? null),
    checks: { ...scores, financial_claim: evidence.some((c) => c.id === "amount"), evidence },
  };
}

// ── 5. Save ──────────────────────────────────────────────────────────────────
type OwnerMatch = { owner_id: string | null; owner_email: string | null; ambiguous: boolean };

async function ownerResolver(): Promise<(name?: string | null) => OwnerMatch> {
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
  const { transcript, title } = input;
  const projectId = input.projectId || DEFAULT_PROJECT_ID;
  const meetingDate = input.meetingDate || new Date().toISOString();

  const attack = await checkInjection(transcript);
  if (!attack.safe) throw new InjectionError(attack.confidence);

  const extracted = await extract(transcript);
  // Enkrypt limits requests per minute; enkryptPost retries when it says so.
  const verified = await mapLimit(extracted, 3, (i) => verify(i, transcript, title));

  // 4. Redact personal data before anything is stored or embedded.
  let pii_found = 0;
  const clean = await mapLimit(verified, 3, async (item) => {
    const text = redactPII(item.text);
    const quote = redactPII(item.source_quote);
    pii_found += text.count + quote.count;
    if (text.count + quote.count === 0 && (await enkryptPiiCheck(`${item.text}\n${item.source_quote}`))) {
      // Detected but not locatable by our patterns: let a person look.
      console.warn("[pipeline] Enkrypt flagged personal data the local patterns missed");
    }
    return { ...item, text: text.redacted, source_quote: quote.redacted };
  });

  let meetingId = input.meetingId;
  if (!meetingId) {
    const { data, error } = await supabase
      .from("meetings")
      .insert({ title, date: meetingDate, source_type: "upload", transcript_text: transcript, project_id: projectId })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    meetingId = data.id as string;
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
