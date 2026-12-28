/**
 * Finds amounts the way Indian students actually say them: ₹5,000, Rs 1,50,000,
 * 50k, 2 lakh, 1.5 crore, "fifty thousand", "do lakh", "pachaas hazaar".
 * Used to check that an amount in an AI-written task was really spoken.
 */
const UNITS: Record<string, number> = {
  k: 1e3, thousand: 1e3, hazaar: 1e3, hazar: 1e3, hajar: 1e3, aayiram: 1e3, ayiram: 1e3,
  lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, latcham: 1e5, l: 1e5,
  crore: 1e7, crores: 1e7, cr: 1e7, kodi: 1e7, million: 1e6, hundred: 100, sau: 100,
};
const WORDS: Record<string, number> = {
  a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90, half: 0.5,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9,
  das: 10, pandrah: 15, bees: 20, pachees: 25, tees: 30, chalis: 40, pachaas: 50, pachas: 50,
  dedh: 1.5, dhai: 2.5,
  oru: 1, rendu: 2, moonu: 3, naalu: 4, anju: 5, pathu: 10, ambadhu: 50, aimbadhu: 50,
};
const TENS = "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety";
const word = Object.keys(WORDS).join("|");
const unit = Object.keys(UNITS).filter((u) => u !== "l").join("|");
const NUM = "\\d[\\d,]*(?:\\.\\d+)?";
const PATTERN = new RegExp(
  `(?:(₹|\\brs\\.?|\\binr|\\$)\\s*)?` +
    `(?:(${NUM})|\\b(?:(${TENS})[\\s-]+)?(${word})\\b)` +
    `(?:\\s*-?\\s*(${unit}|l(?=\\b))\\b)?` +
    `(?:\\s*(?:/-|(rupees?|rupaye|rupay|rupaiye|bucks|ruba|roobai|dollars?|inr|rs)\\b))?`,
  "gi"
);

export type Amount = { value: number; raw: string; currency: "INR" | "USD" };

export function findAmounts(text: string | null | undefined): Amount[] {
  const out: Amount[] = [];
  for (const m of (text ?? "").matchAll(PATTERN)) {
    const [raw, symbol, digits, tens, small, u, tail] = m;
    const slashDash = raw.trimEnd().endsWith("/-");
    // A bare number ("50 people", "Friday 5") is not an amount.
    if (!symbol && !tail && !slashDash && !u) continue;
    // "a hundred", "do sau" alone could be a head-count; need a currency word.
    if (!symbol && !tail && !slashDash && UNITS[u?.toLowerCase()] === 100) continue;
    if (u?.toLowerCase() === "l" && !symbol && !tail) continue; // "2 l" = litres
    const base = digits
      ? parseFloat(digits.replace(/,/g, ""))
      : (tens ? WORDS[tens.toLowerCase()] : 0) + WORDS[small.toLowerCase()];
    const value = Math.round(base * (u ? UNITS[u.toLowerCase()] : 1) * 100) / 100;
    const usd = symbol === "$" || /^dollar/i.test(tail ?? "");
    out.push({ value, raw: raw.trim(), currency: usd ? "USD" : "INR" });
  }
  return out;
}

export const formatInr = (n: number) => "₹" + n.toLocaleString("en-IN");
export const formatAmount = (a: Amount) =>
  a.currency === "USD" ? "$" + a.value.toLocaleString("en-US") : formatInr(a.value);

/** Amounts in `claim` that were never said in `source`. */
export function unsupportedAmounts(claim: string, source: string): Amount[] {
  const said = findAmounts(source);
  return findAmounts(claim).filter((c) => !said.some((s) => s.value === c.value && s.currency === c.currency));
}
