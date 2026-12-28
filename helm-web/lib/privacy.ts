/** Hides personal details before anything is stored or sent to an AI. Runs on our own server. */
const PATTERNS: [RegExp, string][] = [
  [/\b[A-Z]{5}\d{4}[A-Z]\b/g, "REDACTED_PAN"],
  [/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,}/g, "REDACTED_EMAIL"],
  [/\b[a-zA-Z0-9][a-zA-Z0-9._-]+@[a-zA-Z]{2,}\b/g, "REDACTED_UPI"],
  [/\b[A-Z]{4}0[A-Z0-9]{6}\b/g, "REDACTED_IFSC"],
  [/\b(?:\d{4}[\s-]?){3}\d{4}\b/g, "REDACTED_CARD"],
  [/(?<=\b(?:account|acct|a\/c)\b[^\d\n]{0,20})\d{9,18}\b/gi, "REDACTED_ACCOUNT"],
  [/(?:\+91[\s-]?|\b0)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}\b/g, "REDACTED_PHONE"],
  [/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, "REDACTED_AADHAAR"],
  [/\+(?!91\b)\d{1,3}[\s-]?\(?\d{1,4}\)?[\s-]?\d{3,5}[\s-]?\d{4,8}/g, "REDACTED_PHONE"],
];

export function redactPII(text: string): { redacted: string; count: number } {
  let count = 0;
  let redacted = text;
  for (const [pattern, label] of PATTERNS) {
    redacted = redacted.replace(pattern, () => (count++, `[${label}]`));
  }
  return { redacted, count };
}
