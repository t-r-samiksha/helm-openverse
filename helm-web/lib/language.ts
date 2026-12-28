/** Which language someone talks in, from their own lines in the meeting. */
export const LANGUAGES = ["English", "Hinglish", "Tanglish"] as const;
export type Language = (typeof LANGUAGES)[number];

// Everyday words, leaving out ones that are also English ("main" is Hindi for "I").
const HINDI = /\b(hai|hain|nahi|nahin|kya|kar|karo|karna|karenge|karunga|karungi|dunga|dungi|denge|mera|meri|mujhe|hum|tum|aap|yaar|bhai|accha|acha|theek|thik|kal|tak|abhi|baad|mein|ko|ka|ki|ke|se|aur|lekin|toh|bhi|sab|kaise|kyun|kab|chalo|haan|wala|raha|rahi|rahe|hoga|liye|paas|bas|matlab|woh|yeh|ho|gaya)\b/g;
const TAMIL = /\b(naan|naa|nan|nee|neenga|naanga|enna|epdi|eppadi|illa|illai|iruku|irukku|irukken|irukka|panren|pannren|pannu|pannunga|pannalam|panniduven|pannidren|panna|venum|vendam|da|di|dei|machan|seri|sari|naalaikku|nalaiku|naalai|inniku|innaiku|adhu|idhu|athu|ithu|romba|konjam|mudikkiren|mudichiduren|mudiyum|mudiyadhu|anuppuren|anupuren|paakalam|paathukalam|ku|la|aana|aama|ama|sollu|vaanga|podhum|kandippa|pesuren|panlaam|ellam|yaaru|eppo|enga|unga|nalla)\b/g;

export function detectLanguage(text: string): Language {
  const t = text.toLowerCase();
  const total = t.match(/[a-z']+/g)?.length ?? 0;
  if (/[\u0900-\u097F]/.test(t)) return "Hinglish";
  if (/[\u0B80-\u0BFF]/.test(t)) return "Tanglish";
  const hi = t.match(HINDI)?.length ?? 0;
  const ta = t.match(TAMIL)?.length ?? 0;
  // A stray "yaar" in English talk isn't Hinglish.
  if (Math.max(hi, ta) < 2 || Math.max(hi, ta) / total < 0.08) return "English";
  return ta > hi ? "Tanglish" : "Hinglish";
}

/** The owner's own lines; if they never spoke, English is the safe choice. */
export function languageOf(owner: string | null | undefined, transcript: string | null | undefined): Language {
  const first = owner?.trim().split(/\s+/)[0]?.toLowerCase();
  if (!first || !transcript) return "English";
  const lines = transcript.split(/\r?\n/).flatMap((l) => {
    const m = l.match(/^\s*(?:\[[^\]]*\]\s*)?([^:\]]{1,40}):\s*(.+)$/);
    return m && m[1].trim().toLowerCase().split(/\s+/)[0] === first ? [m[2]] : [];
  });
  return detectLanguage(lines.join(" "));
}
