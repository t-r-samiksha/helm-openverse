import { Agent } from "@mastra/core/agent";
import { generationModel } from "../../model.ts";

/**
 * The single extraction agent, shared by every ingest path: the upload
 * pipeline (app/api/pipeline), live-meeting recordings
 * (app/api/meetings/record) and the eval runner (app/api/evals/run), so
 * evals measure the prompt that actually runs in production.
 * Produces the ExtractionResultSchema shape: { items: [...] }.
 */
export const EXTRACTION_INSTRUCTIONS = `
You read a meeting transcript and extract every DECISION and ACTION ITEM —
including ones that are uncertain, secondhand, or hedged ("I think someone
agreed…", "I might be misremembering…", "as I understood it…").
Do NOT skip a line just because the speaker is unsure; extract the potential
commitment and let downstream review decide its validity.
Do NOT invent people, numbers, or facts that are completely absent from the
transcript, but DO extract commitments that are implied or reported.

Meetings may mix English with Hindi or Tamil ("kal tak kar dunga", "naalaikku
mudichiduren"). Understand all of it. Write text in English, but copy
source_quote and deadline.raw exactly as spoken, never translated.

Transcript lines are formatted "[MM:SS] SpeakerName: text". Use the speaker
label to resolve first-person pronouns ("I", "me", "my") to that speaker's
name when a line commits to something in first person — e.g. "[00:28] Ramesh:
I will work on the dashboard." means owner is "Ramesh", not "the speaker".
Never write "the speaker" or "I" as an owner in the extracted text — always
substitute the resolved name from the speaker label.

FOR EACH ITEM, PRODUCE:
- type: "decision" or "action_item"
- text: one self-contained English sentence stating the commitment as a fact.
  If an amount of money was said for it, include it in digits, keeping its size
  exactly ("pachaas hazaar rupaye" → "₹50,000", "2 lakh" → "₹2,00,000").
  Never add, convert or total amounts that were not said.
- owner: person responsible, as named (resolved from the speaker label if the
  commitment was first-person). OMIT if truly no speaker label or name exists.
- deadline: { "raw": "..." } — as spoken. OMIT resolved_iso unless explicit year.
- dependency_hints: what THIS item is waiting on, as short phrases naming the
  blocking work (e.g. ["Rahul's Postgres setup"]). OMIT if this item is not
  blocked by anything.
- supersedes_hint: for a decision that changes or reverses an earlier choice,
  the earlier choice in a few words (e.g. "use MongoDB"). OMIT otherwise.
- source_quote: EXACT words from transcript. Mandatory.
- source_timestamp: seconds from [MM:SS] marker. OMIT if unknown.

DEPENDENCY DIRECTION (important)
- dependency_hints go ONLY on the item that is WAITING, never on the item
  doing the blocking.
- Example: "Sreya: my dashboard is blocked until Rahul's Postgres is live."
  → Sreya's dashboard item gets dependency_hints ["Rahul's Postgres setup"].
  Rahul's Postgres item gets NO dependency_hints.
- If someone says they are blocked or waiting, extract their blocked work as
  its own action item (owner = that person) carrying the dependency_hints,
  even if they made no new commitment in this meeting.

REVERSALS (important)
- Phrases like "change of plan", "moving from X to Y", "instead of X",
  "we're no longer doing X", "that's a reversal" mean the decision replaces an
  earlier one: set supersedes_hint to the earlier choice (e.g. "use MongoDB").

RULES
- ONE item per distinct task/decision. Merge across lines.
- Extract reported/secondhand commitments ("Alex confirmed he'll…") as items.
- Work handed out by whoever runs the meeting is an action item even if nobody
  answers ("you'll be working on the design", "marketing, you look into prices",
  a list of who does what read from a slide). Write one item for EACH person
  given work, owned by that person, not by the one handing it out.
- Skip small talk, warm-up games and how the meeting itself is run.

OUTPUT: ONLY JSON, no prose: { "items": [ { ... } ] }
`;

export const extractionAgent = new Agent({
  id: "extraction-agent",
  name: "Extraction Agent",
  model: generationModel,
  instructions: EXTRACTION_INSTRUCTIONS,
});
